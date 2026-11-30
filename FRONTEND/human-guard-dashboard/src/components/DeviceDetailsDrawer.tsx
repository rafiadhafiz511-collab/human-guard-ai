import { useEffect, useState, type FormEvent } from "react";

import api from "../api/client";
import type { Device } from "../types";
import { requestDeviceOTA } from "../api/firmware";
import {
  assignDeviceToRoom,
  getHomeRooms,
  removeDeviceFromRoom,
  type Room,
} from "../api/rooms";

type DeviceChannelItem = {
  id: string;
  device_id?: string;
  channel_number: number;
  name: string;
  type: string;
  state: string;
};

type Props = {
  device: Device | null;
  onClose: () => void;
  onUpdated?: () => void | Promise<void>;
};

function getDeviceLabel(deviceType: string) {
  switch (deviceType?.toUpperCase()) {
    case "SMART_PUMP":
      return "Smart Pump";

    case "SMART_PLUG":
      return "Smart Plug";

    case "CAMERA":
      return "Security Camera";

    default:
      return deviceType || "Device";
  }
}

function formatDate(value?: string | null) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

export default function DeviceDetailsDrawer({
  device,
  onClose,
  onUpdated,
}: Props) {
  const [firmwareId, setFirmwareId] = useState("");
  const [otaLoading, setOtaLoading] = useState(false);
  const [otaMessage, setOtaMessage] = useState("");
  const [otaError, setOtaError] = useState("");

  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomSaving, setRoomSaving] = useState(false);
  const [roomMessage, setRoomMessage] = useState("");
  const [roomError, setRoomError] = useState("");

  // Multi-channel states
  const [channels, setChannels] = useState<DeviceChannelItem[]>([]);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [channelNumber, setChannelNumber] = useState("1");
  const [channelName, setChannelName] = useState("");
  const [channelType, setChannelType] = useState("LIGHT");
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [channelMessage, setChannelMessage] = useState("");
  const [channelError, setChannelError] = useState("");
  const [busyChannelId, setBusyChannelId] = useState<string | null>(null);

  async function loadChannels(targetDeviceId: string) {
    try {
      setChannelsLoading(true);
      const res = await api.get(`/devices/${targetDeviceId}/channels`);
      const list = Array.isArray(res.data) ? res.data : [];
      list.sort(
        (a: DeviceChannelItem, b: DeviceChannelItem) =>
          Number(a.channel_number) - Number(b.channel_number)
      );
      setChannels(list);
    } catch (error: any) {
      setChannelError(
        error?.response?.data?.detail ||
          error?.message ||
          "Failed to load channels."
      );
    } finally {
      setChannelsLoading(false);
    }
  }

  useEffect(() => {
    if (!device) {
      return;
    }

    const initialRoomId = device.room_id ?? null;
    setActiveRoomId(initialRoomId);
    setSelectedRoomId(initialRoomId ?? "");
    setRoomMessage("");
    setRoomError("");
    setChannelMessage("");
    setChannelError("");

    const initialChannels = Array.isArray((device as any).channels)
      ? ([...(device as any).channels] as DeviceChannelItem[])
      : [];
    if (initialChannels.length > 0) {
      initialChannels.sort(
        (a, b) => Number(a.channel_number) - Number(b.channel_number)
      );
      setChannels(initialChannels);
    }

    void loadChannels(device.device_id);

    const homeId = device.home_id || localStorage.getItem("current_home_id") || "";
    if (!homeId) {
      setRooms([]);
      return;
    }

    let cancelled = false;

    async function loadRooms() {
      try {
        setRoomsLoading(true);
        const data = await getHomeRooms(homeId);
        if (!cancelled) {
          setRooms(data);
        }
      } catch (error: any) {
        if (!cancelled) {
          setRoomError(
            error?.response?.data?.detail ||
              error?.message ||
              "Failed to load rooms."
          );
        }
      } finally {
        if (!cancelled) {
          setRoomsLoading(false);
        }
      }
    }

    loadRooms();

    return () => {
      cancelled = true;
    };
  }, [device]);

  if (!device) {
    return null;
  }

  const currentDevice = device;
  const effectiveHomeId =
    currentDevice.home_id || localStorage.getItem("current_home_id") || "home-1";

  const currentRoomName =
    rooms.find((r) => r.id === activeRoomId)?.name ||
    (activeRoomId ? activeRoomId : "Unassigned");

  async function handleAddChannel(event: FormEvent) {
    event.preventDefault();
    setChannelMessage("");
    setChannelError("");

    const parsedNum = Number(channelNumber);
    if (!Number.isInteger(parsedNum) || parsedNum < 1) {
      setChannelError("Channel number must be 1 or greater.");
      return;
    }

    if (!channelName.trim()) {
      setChannelError("Channel name is required.");
      return;
    }

    try {
      setCreatingChannel(true);
      await api.post(`/devices/${currentDevice.device_id}/channels`, {
        channel_number: parsedNum,
        name: channelName.trim(),
        type: channelType.trim().toUpperCase() || "LIGHT",
      });

      setChannelName("");
      setChannelNumber(String(parsedNum + 1));
      setChannelMessage(`Channel #${parsedNum} added.`);
      await loadChannels(currentDevice.device_id);
      await onUpdated?.();
    } catch (error: any) {
      setChannelError(
        error?.response?.data?.detail ||
          error?.message ||
          "Failed to create channel."
      );
    } finally {
      setCreatingChannel(false);
    }
  }

  async function handleChannelCommand(
    ch: DeviceChannelItem,
    nextState: "ON" | "OFF"
  ) {
    setChannelMessage("");
    setChannelError("");
    setBusyChannelId(ch.id);

    try {
      await api.post(
        `/devices/${currentDevice.device_id}/channels/${ch.id}/command`,
        null,
        {
          params: { command: nextState },
        }
      );

      setChannels((prev) =>
        prev.map((item) =>
          item.id === ch.id ? { ...item, state: nextState } : item
        )
      );
      setChannelMessage(
        `CH${ch.channel_number} (${ch.name}) -> ${nextState}`
      );
      await onUpdated?.();
    } catch (error: any) {
      setChannelError(
        error?.response?.data?.detail ||
          error?.message ||
          "Failed to send channel command."
      );
    } finally {
      setBusyChannelId(null);
    }
  }

  async function handleSaveRoom() {
    setRoomMessage("");
    setRoomError("");

    try {
      setRoomSaving(true);

      if (!selectedRoomId) {
        if (!activeRoomId) {
          setRoomMessage("Device is already unassigned.");
          return;
        }

        const res = await removeDeviceFromRoom(
          effectiveHomeId,
          activeRoomId,
          currentDevice.device_id
        );
        setActiveRoomId(null);
        setSelectedRoomId("");
        setRoomMessage(res?.message || "Device removed from room.");
      } else {
        const res = await assignDeviceToRoom(
          effectiveHomeId,
          selectedRoomId,
          currentDevice.device_id
        );
        setActiveRoomId(selectedRoomId);
        setRoomMessage(res?.message || "Device assigned to room successfully.");
      }

      await onUpdated?.();
    } catch (error: any) {
      setRoomError(
        error?.response?.data?.detail ||
          error?.message ||
          "Failed to update room assignment."
      );
    } finally {
      setRoomSaving(false);
    }
  }

  async function handleOTAUpdate() {
    setOtaMessage("");
    setOtaError("");

    if (!firmwareId.trim()) {
      setOtaError("Firmware ID is required");
      return;
    }

    const parsedFirmwareId = Number(firmwareId);

    if (!Number.isInteger(parsedFirmwareId)) {
      setOtaError("Firmware ID must be a number");
      return;
    }

    try {
      setOtaLoading(true);

      const response = await requestDeviceOTA(
        currentDevice.device_id,
        parsedFirmwareId
      );

      setOtaMessage(
        response?.message || "OTA update request sent successfully."
      );
    } catch (error: any) {
      setOtaError(
        error?.response?.data?.detail ||
          error?.message ||
          "OTA update request failed."
      );
    } finally {
      setOtaLoading(false);
    }
  }

  const isOnline = currentDevice.status?.toLowerCase() === "online";

  const isOn = currentDevice.state?.toUpperCase() === "ON";

  const deviceLabel = getDeviceLabel(currentDevice.device_type);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              Device Details
            </p>

            <h2 className="mt-1 truncate text-xl font-bold text-slate-900">
              {currentDevice.device_name}
            </h2>

            <p className="mt-0.5 text-sm text-slate-500">{deviceLabel}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close device details"
            className="ml-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Connection Status
                </p>

                <p
                  className={
                    isOnline
                      ? "mt-1 text-lg font-bold text-green-600"
                      : "mt-1 text-lg font-bold text-red-600"
                  }
                >
                  {isOnline ? "Online" : "Offline"}
                </p>
              </div>

              <span
                className={
                  isOnline
                    ? "relative flex h-4 w-4"
                    : "flex h-4 w-4 rounded-full bg-red-500"
                }
              >
                {isOnline && (
                  <>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-50" />

                    <span className="relative inline-flex h-4 w-4 rounded-full bg-green-500" />
                  </>
                )}
              </span>
            </div>
          </section>

          <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Current Power
                </p>

                <p
                  className={
                    isOn
                      ? "mt-1 text-2xl font-bold text-green-600"
                      : "mt-1 text-2xl font-bold text-slate-400"
                  }
                >
                  {isOn ? "ON" : "OFF"}
                </p>
              </div>

              <span
                className={
                  isOn
                    ? "rounded-lg bg-green-100 px-3 py-1.5 text-xs font-semibold text-green-700"
                    : "rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500"
                }
              >
                {isOn ? "Running" : "Stopped"}
              </span>
            </div>
          </section>

          {/* =================================================
              MULTI-CHANNEL CONTROL & ADD CHANNEL
          ================================================== */}
          <section className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Channels ({channels.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadChannels(currentDevice.device_id)}
                disabled={channelsLoading}
                className="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50"
              >
                {channelsLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              {channelsLoading && channels.length === 0 ? (
                <p className="text-xs text-slate-500">Loading channels...</p>
              ) : channels.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No channels configured yet. Add one below.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {channels.map((ch) => {
                    const chIsOn = ch.state?.toUpperCase() === "ON";
                    const isBusy = busyChannelId === ch.id;

                    return (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-blue-700">
                              CH{ch.channel_number}
                            </span>
                            <span className="truncate text-sm font-semibold text-slate-800">
                              {ch.name}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {ch.type} •{" "}
                            <strong
                              className={
                                chIsOn ? "text-green-600" : "text-slate-600"
                              }
                            >
                              {chIsOn ? "ON" : "OFF"}
                            </strong>
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleChannelCommand(
                              ch,
                              chIsOn ? "OFF" : "ON"
                            )
                          }
                          className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                            chIsOn
                              ? "bg-amber-500 text-white hover:bg-amber-600"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                        >
                          {isBusy ? "..." : chIsOn ? "Turn OFF" : "Turn ON"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <form
                onSubmit={(e) => void handleAddChannel(e)}
                className="space-y-3 border-t border-slate-100 pt-4"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Add New Channel
                </p>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Ch #
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={channelNumber}
                      onChange={(e) => setChannelNumber(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Name
                    </label>
                    <input
                      type="text"
                      value={channelName}
                      onChange={(e) => setChannelName(e.target.value)}
                      placeholder="e.g. Ceiling Fan"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Type
                  </label>
                  <select
                    value={channelType}
                    onChange={(e) => setChannelType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="LIGHT">LIGHT</option>
                    <option value="FAN">FAN</option>
                    <option value="SWITCH">SWITCH</option>
                    <option value="PUMP">PUMP</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={creatingChannel}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {creatingChannel ? "Adding Channel..." : "Add Channel"}
                </button>

                {channelMessage && (
                  <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700">
                    {channelMessage}
                  </div>
                )}

                {channelError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {channelError}
                  </div>
                )}
              </form>
            </div>
          </section>

          {/* =================================================
              DEVICE INFORMATION
          ================================================== */}
          <section className="mt-6">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Device Information
            </h3>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="space-y-4 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
                  <span className="text-slate-500">Device ID</span>

                  <span className="max-w-[210px] break-all text-right font-mono text-xs font-semibold text-slate-800">
                    {currentDevice.device_id}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <span className="text-slate-500">Type</span>

                  <span className="font-semibold text-slate-800">
                    {deviceLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <span className="text-slate-500">Firmware</span>

                  <span className="font-mono text-xs font-semibold text-slate-800">
                    {currentDevice.firmware_version || "Unknown"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <span className="text-slate-500">Home</span>

                  <span className="font-mono text-xs text-slate-700">
                    {currentDevice.home_id || "Not assigned"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <span className="text-slate-500">Room</span>

                  <span className="text-xs font-semibold text-slate-800">
                    {currentRoomName}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-500">Last Seen</span>

                  <span className="max-w-[210px] text-right text-xs text-slate-700">
                    {formatDate(currentDevice.last_seen)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="mt-6">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Room Assignment
            </h3>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <p className="text-sm font-semibold text-slate-800">
                  Assign to Room
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Choose a room for this device or leave unassigned.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    Select Room
                  </label>

                  <select
                    value={selectedRoomId}
                    disabled={roomsLoading || roomSaving}
                    onChange={(event) => {
                      setSelectedRoomId(event.target.value);
                      setRoomMessage("");
                      setRoomError("");
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                  >
                    <option value="">— No Room (Unassigned) —</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleSaveRoom}
                  disabled={
                    roomSaving ||
                    roomsLoading ||
                    selectedRoomId === (activeRoomId ?? "")
                  }
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {roomSaving ? "Saving Room..." : "Save Room"}
                </button>

                {roomMessage && (
                  <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-xs font-medium text-green-700">
                    {roomMessage}
                  </div>
                )}

                {roomError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                    {roomError}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="mt-6">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Firmware Update
            </h3>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <p className="text-sm font-semibold text-slate-800">
                  OTA Update
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Send a firmware update request to this device.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    Firmware ID
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={firmwareId}
                    onChange={(event) => {
                      setFirmwareId(event.target.value);
                      setOtaMessage("");
                      setOtaError("");
                    }}
                    placeholder="Example: 1"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleOTAUpdate}
                  disabled={otaLoading}
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {otaLoading ? "Sending OTA Request..." : "Request Firmware Update"}
                </button>

                {otaMessage && (
                  <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-xs font-medium text-green-700">
                    {otaMessage}
                  </div>
                )}

                {otaError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                    {otaError}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="mt-6">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Command Status
            </h3>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <span className="text-slate-500">Pending Command</span>

                  <span
                    className={
                      currentDevice.pending_command
                        ? "rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700"
                        : "rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500"
                    }
                  >
                    {currentDevice.pending_command || "None"}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-500">Updated</span>

                  <span className="max-w-[210px] text-right text-xs text-slate-700">
                    {formatDate(currentDevice.command_updated_at)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="mt-6">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Automation
            </h3>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Automation
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Automatic device control
                </p>
              </div>

              <span
                className={
                  currentDevice.is_auto
                    ? "rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700"
                    : "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500"
                }
              >
                {currentDevice.is_auto ? "Enabled" : "Disabled"}
              </span>
            </div>
          </section>
        </div>

        <div className="border-t border-slate-200 bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
}
