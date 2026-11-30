import asyncio
import json
import logging
import os
import ssl
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import paho.mqtt.client as mqtt
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from app.core.websocket_manager import manager
from app.database.database import SessionLocal
from app.models.device import Device
from app.models.device_channel import DeviceChannel


logger = logging.getLogger(__name__)


# ============================================================
# ENVIRONMENT CONFIGURATION
# ============================================================

# mqtt.py -> backend/app/core/mqtt.py
# parents[2] -> backend/
BACKEND_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_ROOT / ".env"
load_dotenv(dotenv_path=ENV_FILE)


def _get_int_env(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError:
        logger.warning("Invalid integer for %s=%r, using default=%s", name, raw, default)
        return default


def _get_bool_env(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _normalize_state(raw_state: Any) -> str | None:
    if raw_state is None:
        return None
    if isinstance(raw_state, bool):
        return "ON" if raw_state else "OFF"
    text = str(raw_state).strip().upper()
    if text in ("ON", "1", "TRUE", "LIGHT_ON", "TURN_ON"):
        return "ON"
    if text in ("OFF", "0", "FALSE", "LIGHT_OFF", "TURN_OFF"):
        return "OFF"
    return text if text else None


# ============================================================
# GLOBAL EVENT LOOP REFERENCE FOR THREAD-SAFE WS BROADCAST
# ============================================================

main_loop: asyncio.AbstractEventLoop | None = None


def set_main_event_loop(loop: asyncio.AbstractEventLoop) -> None:
    """FastAPI মূল async event loop রেফারেন্স সেট করে।"""
    global main_loop
    main_loop = loop


# ============================================================
# MQTT CONFIGURATION
# ============================================================

MQTT_BROKER_HOST = (
    os.getenv("MQTT_BROKER")
    or os.getenv("MQTT_BROKER_HOST")
    or "localhost"
)
MQTT_BROKER_PORT = _get_int_env(
    "MQTT_PORT",
    _get_int_env("MQTT_BROKER_PORT", 1883),
)
MQTT_KEEPALIVE = _get_int_env("MQTT_KEEPALIVE", 60)
MQTT_USERNAME = (os.getenv("MQTT_USERNAME") or "").strip()
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD") or ""
MQTT_USE_TLS = _get_bool_env("MQTT_TLS", default=(MQTT_BROKER_PORT == 8883))

MQTT_TOPIC_TELEMETRY = "humantech/devices/+/telemetry"
MQTT_TOPIC_COMMAND = "humantech/devices/{device_id}/command"


# ============================================================
# MQTT CLIENT SETUP
# ============================================================

mqtt_client = mqtt.Client()
if MQTT_USERNAME:
    mqtt_client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD or None)

if MQTT_USE_TLS:
    mqtt_client.tls_set(cert_reqs=ssl.CERT_REQUIRED)

_mqtt_started = False
_mqtt_lock = threading.Lock()


# ============================================================
# TOPIC & JSON HELPERS
# ============================================================

def get_device_id_from_topic(topic: str) -> str | None:
    """
    Extract hardware device_id from:
    humantech/devices/{device_id}/telemetry
    """
    parts = topic.split("/")
    if (
        len(parts) == 4
        and parts[0] == "humantech"
        and parts[1] == "devices"
        and parts[3] == "telemetry"
    ):
        return parts[2]
    return None


def decode_json_payload(payload: bytes) -> dict[str, Any] | None:
    """Decode MQTT payload as a JSON dictionary."""
    try:
        decoded = payload.decode("utf-8")
        data = json.loads(decoded)
        if isinstance(data, dict):
            return data
        logger.warning("MQTT payload must be a JSON object")
    except UnicodeDecodeError:
        logger.warning("MQTT payload is not valid UTF-8")
    except json.JSONDecodeError:
        logger.warning("MQTT payload is not valid JSON")
    return None


# ============================================================
# MQTT CALLBACKS
# ============================================================

def on_connect(client, userdata, flags, rc):
    """MQTT broker connection callback."""
    if rc == 0:
        print(f"[MQTT] Connected to {MQTT_BROKER_HOST}:{MQTT_BROKER_PORT}", flush=True)
        logger.info("MQTT connected successfully: %s:%s", MQTT_BROKER_HOST, MQTT_BROKER_PORT)
        result, _ = client.subscribe(MQTT_TOPIC_TELEMETRY, qos=1)
        if result == mqtt.MQTT_ERR_SUCCESS:
            print(f"[MQTT] Subscribed to {MQTT_TOPIC_TELEMETRY}", flush=True)
            logger.info("MQTT subscribed: %s", MQTT_TOPIC_TELEMETRY)
        else:
            print(f"[MQTT] Subscription failed: rc={result}", flush=True)
            logger.error("MQTT subscription failed: %s", result)
    else:
        print(f"[MQTT] Connection failed. rc={rc}", flush=True)
        logger.error("MQTT connection failed. rc=%s", rc)


def on_disconnect(client, userdata, rc):
    """MQTT disconnect callback."""
    if rc == 0:
        print("[MQTT] Disconnected normally.", flush=True)
        logger.info("MQTT disconnected normally.")
    else:
        print(f"[MQTT] Disconnected unexpectedly. rc={rc}", flush=True)
        logger.warning("MQTT disconnected unexpectedly. rc=%s", rc)


# ============================================================
# WEBSOCKET BROADCAST (THREAD-SAFE)
# ============================================================

def broadcast_to_home(home_id: str | None, payload: dict[str, Any]) -> None:
    """
    MQTT ব্যাকগ্রাউন্ড থ্রেড থেকে নিরাপদে FastAPI মূল event loop-এ
    WebSocket ব্রডকাস্ট শিডিউল করে।
    """
    if not home_id:
        return

    loop = main_loop
    if loop and not loop.is_closed() and loop.is_running():
        asyncio.run_coroutine_threadsafe(
            manager.broadcast_to_home(str(home_id), payload),
            loop,
        )
    else:
        logger.warning(
            "Main event loop is not running. WS broadcast skipped for home=%s",
            home_id,
        )


# ============================================================
# TELEMETRY PROCESSING
# ============================================================

def process_telemetry_message(device_id: str, telemetry_data: dict[str, Any]) -> None:
    """Process telemetry, update Device & DeviceChannel, trigger automation, and broadcast via WS."""
    db: Session = SessionLocal()

    try:
        device = db.query(Device).filter(Device.device_id == device_id).first()

        if not device:
            logger.warning("Telemetry received from unknown device_id=%s", device_id)
            return

        now_utc = datetime.now(timezone.utc)
        device.last_seen = now_utc
        device.status = "online"

        normalized_state = _normalize_state(telemetry_data.get("state"))
        if normalized_state is None and "relay_on" in telemetry_data:
            normalized_state = _normalize_state(telemetry_data.get("relay_on"))

        updated_channels: list[dict[str, Any]] = []

        if normalized_state is not None:
            device.state = normalized_state

            target_channel_num = (
                telemetry_data.get("channel_number")
                or telemetry_data.get("channel")
            )
            channel_query = db.query(DeviceChannel).filter(
                DeviceChannel.device_id.in_([device.id, device.device_id])
            )
            if target_channel_num is not None:
                try:
                    channel_query = channel_query.filter(
                        DeviceChannel.channel_number == int(target_channel_num)
                    )
                except (ValueError, TypeError):
                    pass

            channels = channel_query.all()
            for ch in channels:
                ch.state = normalized_state
                db.add(ch)
                updated_channels.append(
                    {
                        "id": ch.id,
                        "device_id": ch.device_id,
                        "channel_number": ch.channel_number,
                        "name": ch.name,
                        "type": ch.type,
                        "state": ch.state,
                    }
                )

        db.add(device)
        db.commit()
        db.refresh(device)

        print(
            f"[MQTT TELEMETRY] device={device.device_id} state={device.state} "
            f"channels_updated={len(updated_channels)}",
            flush=True,
        )
        logger.info(
            "[MQTT TELEMETRY] device=%s state=%s channels_updated=%s",
            device.device_id,
            device.state,
            len(updated_channels),
        )

        if device.home_id:
            from app.services.automation_engine import process_device_telemetry_or_state

            process_device_telemetry_or_state(
                db=db,
                home_id=str(device.home_id),
                device_id=device.device_id,
                incoming_data=telemetry_data,
            )

        ws_payload = {
            "event": "device_telemetry_update",
            "device_id": device.device_id,
            "device_name": device.device_name,
            "device_type": device.device_type,
            "status": device.status,
            "state": device.state,
            "channels": updated_channels,
            "data": telemetry_data,
            "timestamp": now_utc.isoformat(),
        }

        broadcast_to_home(home_id=device.home_id, payload=ws_payload)

    except Exception:
        db.rollback()
        logger.exception("Failed to process telemetry for device=%s", device_id)
    finally:
        db.close()


def on_message(client, userdata, msg):
    """MQTT incoming message callback."""
    try:
        device_id = get_device_id_from_topic(msg.topic)
        if not device_id:
            logger.warning("Invalid MQTT telemetry topic: %s", msg.topic)
            return

        telemetry_data = decode_json_payload(msg.payload)
        if telemetry_data is None:
            return

        process_telemetry_message(device_id=device_id, telemetry_data=telemetry_data)

    except Exception:
        logger.exception("Unhandled MQTT message error on topic=%s", msg.topic)


# ============================================================
# START / STOP MQTT CLIENT
# ============================================================

def start_mqtt() -> None:
    """Start MQTT client in background thread loop."""
    global _mqtt_started

    with _mqtt_lock:
        if _mqtt_started:
            logger.info("MQTT client already started.")
            return

        mqtt_client.on_connect = on_connect
        mqtt_client.on_disconnect = on_disconnect
        mqtt_client.on_message = on_message

        try:
            mqtt_client.connect_async(
                MQTT_BROKER_HOST,
                MQTT_BROKER_PORT,
                MQTT_KEEPALIVE,
            )
            mqtt_client.loop_start()
            _mqtt_started = True
            print(f"[MQTT] Background loop started -> {MQTT_BROKER_HOST}:{MQTT_BROKER_PORT}", flush=True)
            logger.info("MQTT background loop started.")
        except Exception:
            logger.exception("Failed to start MQTT client.")


def stop_mqtt() -> None:
    """Stop MQTT client safely."""
    global _mqtt_started

    with _mqtt_lock:
        if not _mqtt_started:
            return

        try:
            mqtt_client.loop_stop()
            mqtt_client.disconnect()
        except Exception:
            logger.exception("Error while stopping MQTT client.")
        finally:
            _mqtt_started = False
            print("[MQTT] Client stopped.", flush=True)
            logger.info("MQTT client stopped.")


# ============================================================
# PUBLISH DEVICE COMMAND
# ============================================================

def publish_device_command(device_id: str, command_payload: dict[str, Any]) -> bool:
    """
    Publish command payload to hardware device.
    Topic: humantech/devices/{device_id}/command
    """
    if not device_id or not str(device_id).strip():
        logger.error("Cannot publish command: device_id is empty.")
        return False

    if not isinstance(command_payload, dict):
        logger.error("Command payload must be a dictionary.")
        return False

    if not mqtt_client.is_connected():
        logger.warning("MQTT is not connected. Command not sent. device=%s", device_id)
        return False

    topic = MQTT_TOPIC_COMMAND.format(device_id=str(device_id).strip())

    try:
        payload = json.dumps(command_payload, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("Failed to serialize MQTT command.")
        return False

    try:
        info = mqtt_client.publish(topic, payload, qos=1)
        if info.rc != mqtt.MQTT_ERR_SUCCESS:
            logger.error("MQTT publish failed. device=%s rc=%s", device_id, info.rc)
            return False

        logger.info("[MQTT COMMAND SENT] device=%s topic=%s payload=%s", device_id, topic, payload)
        return True
    except Exception:
        logger.exception("MQTT command publish exception. device=%s", device_id)
        return False