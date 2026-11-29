import { useEffect, useMemo, useState } from "react";
import { useHomeContext } from "../contexts/HomeContext";
import { getDevices, getHomeDevices } from "../api/devices";
import {
  createSchedule,
  deleteSchedule,
  getSchedules,
  toggleSchedule,
  type RepeatValue,
  type Schedule,
} from "../api/schedules";
import type { Device } from "../types";

function formatDisplayTime(rawTime: string): string {
  const parts = rawTime.split(":");
  if (parts.length < 2) return rawTime;
  const hourNum = parseInt(parts[0], 10);
  const minuteStr = parts[1].padStart(2, "0");
  if (Number.isNaN(hourNum)) return rawTime;
  const period = hourNum >= 12 ? "PM" : "AM";
  const displayHour = hourNum % 12 || 12;
  return `${String(displayHour).padStart(2, "0")}:${minuteStr} ${period}`;
}

export default function Schedules() {
  const { currentHomeId, currentHome } = useHomeContext();

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [name, setName] = useState("");
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [time, setTime] = useState("08:00");
  const [repeat, setRepeat] = useState<RepeatValue>("DAILY");
  const [action, setAction] = useState<"ON" | "OFF">("ON");
  const [active, setActive] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      // Load devices first so dropdown always has available devices even if schedules fails
      const deviceList = currentHomeId
        ? await getHomeDevices(currentHomeId)
        : await getDevices();

      setDevices(deviceList);
      if (deviceList.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(deviceList[0].device_id);
      }

      try {
        const scheduleList = await getSchedules();
        setSchedules(scheduleList);
      } catch (schedErr: any) {
        console.error("[SCHEDULES] Failed to load schedules:", schedErr);
        const fullUrl =
          schedErr?.config?.baseURL && schedErr?.config?.url
            ? `${schedErr.config.baseURL}${schedErr.config.url}`
            : schedErr?.config?.url || "";
        const detail =
          schedErr?.response?.data?.detail ||
          schedErr?.message ||
          "Failed to load schedules from server.";
        setError(
          fullUrl
            ? `${detail} (${fullUrl})`
            : typeof detail === "string"
              ? detail
              : "Failed to load schedules from server."
        );
      }
    } catch (devErr) {
      console.error("[SCHEDULES] Failed to load devices:", devErr);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHomeId]);

  const deviceMap = useMemo(() => {
    const map = new Map<string, Device>();
    for (const d of devices) {
      map.set(d.device_id, d);
      map.set(d.id, d);
    }
    return map;
  }, [devices]);

  const openModal = () => {
    setActionError("");
    if (devices.length > 0 && !selectedDeviceId) {
      setSelectedDeviceId(devices[0].device_id);
    }
    setIsModalOpen(true);
  };

  const handleToggleSchedule = async (item: Schedule) => {
    try {
      setActionError("");
      setBusyId(item.id);
      const updated = await toggleSchedule(item.id);
      setSchedules((prev) =>
        prev.map((s) =>
          s.id === item.id ? { ...s, ...updated, active: updated.active ?? !s.active } : s
        )
      );
    } catch (err: any) {
      console.error("[SCHEDULES] Toggle failed:", err);
      setActionError(
        err?.response?.data?.detail || "Failed to update schedule status."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      setActionError("");
      setBusyId(id);
      await deleteSchedule(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
    } catch (err: any) {
      console.error("[SCHEDULES] Delete failed:", err);
      setActionError(
        err?.response?.data?.detail || "Failed to delete schedule."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || !selectedDeviceId) {
      setActionError("Schedule name and target device are required.");
      return;
    }

    try {
      setSubmitting(true);
      setActionError("");
      const created = await createSchedule({
        name: cleanName,
        device_id: selectedDeviceId,
        action,
        time,
        repeat,
        active,
      });

      setSchedules((prev) => [created, ...prev]);
      setName("");
      setTime("08:00");
      setRepeat("DAILY");
      setAction("ON");
      setActive(true);
      setIsModalOpen(false);
    } catch (err: any) {
      console.error("[SCHEDULES] Create failed:", err);
      setActionError(
        err?.response?.data?.detail ||
          "Failed to create schedule. Check backend API."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 md:p-7">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-cyan-400 uppercase">
            Automation • {currentHome?.name ?? "All Devices"}
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-white md:text-2xl">
            Schedules
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Configure time-based device power routines and automated triggers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-2 text-right">
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Active
            </p>
            <p className="text-lg font-bold text-cyan-300">
              {schedules.filter((s) => s.active).length} / {schedules.length}
            </p>
          </div>

          <button
            type="button"
            onClick={openModal}
            className="rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 active:scale-95"
          >
            + New Schedule
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {actionError && !isModalOpen && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* SCHEDULES LIST */}
      {loading ? (
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-10 text-center text-xs text-slate-400">
          Loading schedules...
        </div>
      ) : schedules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <p className="text-sm font-semibold text-slate-300">
            No schedules configured yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Create a routine to turn devices ON or OFF at a specific time.
          </p>
          <button
            type="button"
            onClick={openModal}
            className="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs font-bold text-cyan-400 hover:bg-cyan-500/20"
          >
            Create Schedule
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {schedules.map((item) => {
            const matchedDevice = deviceMap.get(item.device_id);
            const deviceLabel = matchedDevice
              ? `${matchedDevice.device_name} (${matchedDevice.device_id})`
              : item.device_id;
            const isTurnOn =
              item.action === "ON" || item.action === "TURN_ON";
            const isBusy = busyId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-5 transition ${
                  item.active
                    ? "border-slate-800 bg-slate-900/70"
                    : "border-slate-800/60 bg-slate-900/30 opacity-65"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[10px] text-slate-500">
                    {item.id}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteSchedule(item.id)}
                      className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
                    >
                      Delete
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="Toggle schedule"
                      onClick={() => void handleToggleSchedule(item)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-40 ${
                        item.active ? "bg-cyan-500" : "bg-slate-700"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          item.active ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <h3 className="mt-3 text-base font-bold text-white">
                  {item.name}
                </h3>
                <p className="mt-1 truncate text-xs text-slate-400">
                  Device: <span className="text-slate-200">{deviceLabel}</span>
                </p>

                <div className="mt-5 flex items-end justify-between border-t border-slate-800/80 pt-3.5">
                  <div>
                    <div className="font-mono text-xl font-bold text-white">
                      {formatDisplayTime(item.time)}
                    </div>
                    <div className="mt-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      {item.repeat}
                    </div>
                  </div>

                  <span
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                      isTurnOn
                        ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                        : "border border-rose-500/30 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {isTurnOn ? "TURN ON" : "TURN OFF"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE SCHEDULE MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-white">Create New Schedule</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Schedule a device command to run automatically.
            </p>

            <form onSubmit={(e) => void handleCreateSchedule(e)} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Schedule Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Morning Pump Routine"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Target Device
                </label>
                <select
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  required
                >
                  {devices.length === 0 ? (
                    <option value="">No devices found</option>
                  ) : (
                    devices.map((d) => (
                      <option key={d.id} value={d.device_id}>
                        {d.device_name} ({d.device_id})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300">
                    Time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300">
                    Action
                  </label>
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value as "ON" | "OFF")}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  >
                    <option value="ON">ON</option>
                    <option value="OFF">OFF</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300">
                    Repeat
                  </label>
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as RepeatValue)}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  >
                    <option value="DAILY">DAILY</option>
                    <option value="ONCE">ONCE</option>
                    <option value="WEEKDAYS">WEEKDAYS</option>
                    <option value="WEEKENDS">WEEKENDS</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300">
                    Status
                  </label>
                  <select
                    value={active ? "ACTIVE" : "INACTIVE"}
                    onChange={(e) => setActive(e.target.value === "ACTIVE")}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              {actionError && (
                <p className="text-xs text-rose-400">{actionError}</p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 rounded-xl border border-slate-800 bg-slate-900 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedDeviceId}
                  className="flex-1 rounded-xl bg-cyan-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
