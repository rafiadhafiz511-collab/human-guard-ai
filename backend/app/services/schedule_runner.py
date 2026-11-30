import asyncio
import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from app.core.mqtt import publish_device_command
from app.database.database import SessionLocal
from app.models.device import Device
from app.models.schedule import Schedule

logger = logging.getLogger(__name__)

LOCAL_TZ = ZoneInfo("Asia/Dhaka")
_runner_task: asyncio.Task | None = None


def _should_run_today(repeat: str, now_local: datetime) -> bool:
    mode = (repeat or "DAILY").upper()
    weekday = now_local.weekday()  # Mon=0 .. Thu=3, Fri=4, Sat=5, Sun=6
    if mode in ("ONCE", "DAILY"):
        return True
    if mode == "WEEKDAYS":
        return weekday in (0, 1, 2, 3)  # Sun-Thu in BD; change if needed
    if mode == "WEEKENDS":
        return weekday in (4, 5, 6)  # Fri-Sat in BD; change if needed
    return True


def _already_ran_this_minute(schedule: Schedule, now_local: datetime) -> bool:
    if not schedule.last_run_at:
        return False
    last_local = schedule.last_run_at
    if last_local.tzinfo is None:
        last_local = last_local.replace(tzinfo=ZoneInfo("UTC")).astimezone(LOCAL_TZ)
    else:
        last_local = last_local.astimezone(LOCAL_TZ)

    return (
        last_local.year == now_local.year
        and last_local.month == now_local.month
        and last_local.day == now_local.day
        and last_local.hour == now_local.hour
        and last_local.minute == now_local.minute
    )


def _run_due_schedules_once() -> None:
    now_local = datetime.now(LOCAL_TZ)
    db = SessionLocal()
    try:
        schedules = db.query(Schedule).filter(Schedule.active.is_(True)).all()
        changed = False

        for sched in schedules:
            if not sched.time:
                continue

            if sched.time.hour != now_local.hour or sched.time.minute != now_local.minute:
                continue

            if not _should_run_today(sched.repeat, now_local):
                continue

            if _already_ran_this_minute(sched, now_local):
                continue

            device = db.query(Device).filter(Device.id == sched.device_id).first()
            if not device or not device.device_id:
                logger.warning("Schedule %s has no valid device", sched.id)
                continue

            action = (sched.action or "").upper()
            sent = publish_device_command(
                device.device_id,
                {"state": action, "source": "schedule", "schedule_id": sched.id},
            )

            sched.last_run_at = datetime.now(ZoneInfo("UTC")).replace(tzinfo=None)
            if (sched.repeat or "").upper() == "ONCE" and sent:
                sched.active = False

            db.add(sched)
            changed = True
            logger.info(
                "[SCHEDULE EXECUTED] id=%s device=%s action=%s sent=%s",
                sched.id,
                device.device_id,
                action,
                sent,
            )

        if changed:
            db.commit()
    except Exception:
        db.rollback()
        logger.exception("Error while running due schedules")
    finally:
        db.close()


async def _scheduler_loop() -> None:
    logger.info("Schedule runner started (timezone=%s).", LOCAL_TZ)
    while True:
        try:
            await asyncio.to_thread(_run_due_schedules_once)
        except asyncio.CancelledError:
            logger.info("Schedule runner cancelled.")
            break
        except Exception:
            logger.exception("Unexpected error in schedule runner loop")
        await asyncio.sleep(30)


def start_schedule_runner() -> None:
    global _runner_task
    if _runner_task is None or _runner_task.done():
        _runner_task = asyncio.create_task(_scheduler_loop())


async def stop_schedule_runner() -> None:
    global _runner_task
    if _runner_task and not _runner_task.done():
        _runner_task.cancel()
        try:
            await _runner_task
        except asyncio.CancelledError:
            pass
    _runner_task = None