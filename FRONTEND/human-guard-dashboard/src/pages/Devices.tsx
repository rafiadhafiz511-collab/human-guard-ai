import { useEffect, useMemo, useRef, useState } from "react";
import { getHomeDevices } from "../api/devices";
import { getHomeRooms } from "../api/rooms";
import { useHomeContext } from "../contexts/HomeContext";
import type { Device, Room } from "../types";
import { mapApiDevices } from "../api/deviceMapper";
import DashboardDeviceCard from "../components/DashboardDeviceCard";
import DeviceDetailsDrawer from "../components/DeviceDetailsDrawer";

const POLL_INTERVAL_MS = 5000;

export default function Devices() {
  const { currentHomeId, currentHome, loading: homeLoading } = useHomeContext();

  const [devices, setDevices] = useState<Device[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("ALL");

  const isFetchingRef = useRef(false);

  const loadDevices = async (silent = false) => {
    if (!currentHomeId) {
      setDevices([]);
      setLoading(false);
      return;
    }

    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      const apiDevices = await getHomeDevices(currentHomeId);
      setDevices(mapApiDevices(apiDevices));
      setError("");
    } catch (err) {
      console.error("[DEVICES] Failed to load devices:", err);
      if (!silent) {
        setError("Could not load devices. Please try again.");
      }
    } finally {
      isFetchingRef.current = false;
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const loadRooms = async () => {
    if (!currentHomeId) {
      setRooms([]);
      return;
    }
    try {
      const data = await getHomeRooms(currentHomeId);
      setRooms(data);
    } catch (err) {
      console.error("[DEVICES] Failed to load rooms:", err);
      setRooms([]);
    }
  };

  useEffect(() => {
    if (homeLoading) return;
    void loadDevices(false);
    void loadRooms();

    if (!currentHomeId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadDevices(true);
      }
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [currentHomeId, homeLoading]);

  const roomMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const room of rooms) {
      map.set(room.id, room.name);
    }
    return map;
  }, [rooms]);

  const filteredDevices = useMemo(() => {
    return devices.filter((device) => {
      const matchesType =
        filterType === "ALL" ||
        device.device_type?.toUpperCase() === filterType.toUpperCase();

      const q = searchTerm.trim().toLowerCase();
      const roomName = device.room_id ? roomMap.get(device.room_id) ?? "" : "";
      const matchesSearch =
        !q ||
        device.device_name?.toLowerCase().includes(q) ||
        device.device_id?.toLowerCase().includes(q) ||
        roomName.toLowerCase().includes(q);

      return matchesType && matchesSearch;
    });
  }, [devices, filterType, searchTerm, roomMap]);

  if (homeLoading || loading) {
    return (
      <div className="p-6 text-sm text-slate-400">
        Loading devices...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 md:p-7">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white md:text-2xl">
            Devices {currentHome ? `• ${currentHome.name}` : ""}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Control switches, inspect status, and assign rooms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search device or room..."
            className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400"
          />

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-white outline-none focus:border-cyan-400"
          >
            <option value="ALL">All Types</option>
            <option value="PUMP">PUMP</option>
            <option value="SMART_PUMP">SMART_PUMP</option>
            <option value="SMART_PLUG">SMART_PLUG</option>
            <option value="CAMERA">CAMERA</option>
            <option value="SENSOR">SENSOR</option>
          </select>

          <button
            type="button"
            onClick={() => void loadDevices(false)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            Sync
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!currentHomeId ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center text-xs text-slate-400">
          Select or create a home from the sidebar to view devices.
        </div>
      ) : filteredDevices.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center text-xs text-slate-400">
          No devices match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDevices.map((device) => (
            <DashboardDeviceCard
              key={device.device_id || device.id}
              device={device}
              onRefresh={() => void loadDevices(true)}
              onDetails={(d) => setSelectedDevice(d)}
            />
          ))}
        </div>
      )}

      {selectedDevice && (
        <DeviceDetailsDrawer
          device={selectedDevice}
          onClose={() => setSelectedDevice(null)}
          onUpdated={() => void loadDevices(true)}
        />
      )}
    </div>
  );
}
