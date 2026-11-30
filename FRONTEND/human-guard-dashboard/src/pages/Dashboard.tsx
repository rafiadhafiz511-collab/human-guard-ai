import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import AddDeviceModal from "../components/AddDeviceModal";
import { HomeAccessModal } from "../components/HomeAccessModal";
import { ModeGateway } from "../components/ModeGateway";
import { getDashboardStats } from "../api/dashboard";
import { getHomeDevices, sendDeviceCommand } from "../api/devices";
import { getHomeRooms } from "../api/rooms";
import { mapApiDevices } from "../api/deviceMapper";
import { useHomeContext } from "../contexts/HomeContext";
import type { DashboardStats, Device, Room } from "../types";

type PowerPoint = {
  time: string;
  power: number;
};

const WHATSAPP_NUMBER = "8801618898275";

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

export default function Dashboard() {
  const { currentHome, currentHomeId } = useHomeContext();

  const [quickScene, setQuickScene] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [powerData] = useState<PowerPoint[]>([]);

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const statsPromise = getDashboardStats();
      const devicesPromise = currentHomeId
        ? getHomeDevices(currentHomeId).then(mapApiDevices)
        : Promise.resolve<Device[]>([]);
      const roomsPromise = currentHomeId
        ? getHomeRooms(currentHomeId)
        : Promise.resolve<Room[]>([]);

      const [statsRes, devicesRes, roomsRes] = await Promise.all([
        statsPromise,
        devicesPromise,
        roomsPromise,
      ]);

      setStats(statsRes);
      setDevices(devicesRes);
      setRooms(roomsRes);
    } catch (err) {
      console.error("[DASHBOARD] Failed to load dashboard:", err);
      setError("Unable to load dashboard data from the server.");
    } finally {
      setLoading(false);
    }
  }, [currentHomeId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleToggleDevice = async (deviceId: string, nextState: "ON" | "OFF") => {
    setDevices((prev) =>
      prev.map((d) =>
        (d.device_id || d.id) === deviceId ? { ...d, state: nextState } : d
      )
    );

    try {
      await sendDeviceCommand(deviceId, nextState);
      void loadDashboard();
    } catch (err) {
      console.error("[DASHBOARD] Failed to toggle device:", err);
      void loadDashboard();
    }
  };

  const handleSceneTrigger = (sceneName: string) => {
    setQuickScene(sceneName);
    window.setTimeout(() => {
      setQuickScene(null);
    }, 3000);
  };

  const handleRequestSmartHomeSetup = () => {
    const homeLabel = currentHome?.name ? ` (${currentHome.name})` : "";
    const message = encodeURIComponent(
      `আসসালামু আলাইকুম, আমি Smart Home সেটআপ ও আপগ্রেড সম্পর্কে জানতে চাচ্ছি${homeLabel}।`
    );
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const totalDevices = stats?.devices.total ?? devices.length;
  const onlineDevices =
    stats?.devices.online ??
    devices.filter((d) => d.status?.toLowerCase() === "online").length;
  const totalCommands = stats?.commands?.total ?? 0;
  const latestCommand = stats?.latest_command ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 md:p-7">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white md:text-2xl">
              {currentHome ? currentHome.name : "Smart Home Overview"}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              MQTT Live
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Clean control hub for your rooms, connected devices, and automation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsAccessModalOpen(true)}
            disabled={!currentHomeId}
            className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
          >
            QR & Members
          </button>
          <Link
            to="/rooms"
            className="rounded-xl border border-slate-700/80 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            Manage Rooms
          </Link>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400"
          >
            <span>+</span>
            <span>Add Device</span>
          </button>
        </div>
      </div>

      {/* ERROR BANNER */}
      {error && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="rounded-lg bg-rose-500/20 px-3 py-1 font-semibold text-rose-200 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* DUAL-MODE GATEWAY (Smart Pump vs Smart Home) */}
      <ModeGateway
        devices={devices}
        onToggleDevice={handleToggleDevice}
        onRequestSmartHomeSetup={handleRequestSmartHomeSetup}
      />

      {/* COMPACT STATS ROW */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
          <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Devices Online
          </p>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-white">
              {loading
                ? "—"
                : `${formatNumber(onlineDevices)} / ${formatNumber(totalDevices)}`}
            </span>
            <span className="text-xs font-medium text-emerald-400">
              {totalDevices > 0
                ? `${Math.round((onlineDevices / totalDevices) * 100)}% ready`
                : "No devices"}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
          <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Rooms Configured
          </p>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-cyan-300">
              {loading ? "—" : formatNumber(rooms.length)}
            </span>
            <Link
              to="/rooms"
              className="text-xs font-medium text-cyan-400 hover:underline"
            >
              View rooms →
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
          <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Commands Processed
          </p>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-white">
              {loading ? "—" : formatNumber(totalCommands)}
            </span>
            <span className="text-xs text-slate-400">
              {stats?.commands ? `${stats.commands.completed} done` : "Live sync"}
            </span>
          </div>
        </div>
      </div>

      {/* QUICK SCENES */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Quick Scenes</h2>
          {quickScene && (
            <span className="text-xs font-medium text-cyan-300">
              Triggered: {quickScene}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            {
              label: "🚨 Emergency Off",
              value: "Emergency Off",
              cls: "border-rose-500/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20",
            },
            {
              label: "🌙 Night Mode",
              value: "Night Mode",
              cls: "border-indigo-500/25 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20",
            },
            {
              label: "🛡️ Away Guard",
              value: "Away Guard",
              cls: "border-amber-500/25 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20",
            },
            {
              label: "💧 Smart Pump",
              value: "Smart Pump",
              cls: "border-cyan-500/25 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20",
            },
          ].map((scene) => (
            <button
              key={scene.value}
              type="button"
              onClick={() => handleSceneTrigger(scene.value)}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${scene.cls}`}
            >
              {scene.label}
            </button>
          ))}
        </div>
      </div>

      {/* DEVICES & ROOMS SNAPSHOT */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* RECENT DEVICES */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Connected Devices</h2>
              <p className="text-xs text-slate-400">
                Open Devices for full switch & room controls
              </p>
            </div>
            <Link
              to="/devices"
              className="text-xs font-semibold text-cyan-400 hover:underline"
            >
              All devices ({devices.length}) →
            </Link>
          </div>

          {devices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center">
              <p className="text-xs text-slate-400">
                No devices found for this home yet.
              </p>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="mt-3 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
              >
                + Add your first device
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {devices.slice(0, 5).map((device) => {
                const online = device.status?.toLowerCase() === "online";
                const isOn = device.state?.toUpperCase() === "ON";
                return (
                  <div
                    key={device.device_id || device.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {device.device_name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {device.device_id} • {device.device_type}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isOn
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {isOn ? "ON" : "OFF"}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          online ? "bg-emerald-400" : "bg-slate-600"
                        }`}
                        title={online ? "Online" : "Offline"}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ROOMS & LATEST ACTIVITY */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Rooms</h2>
              <Link
                to="/rooms"
                className="text-xs font-semibold text-cyan-400 hover:underline"
              >
                Manage →
              </Link>
            </div>

            {rooms.length === 0 ? (
              <p className="text-xs text-slate-400">
                No rooms added yet. Create rooms to organize devices.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {rooms.map((room) => (
                  <span
                    key={room.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-slate-200"
                  >
                    {room.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
            <h2 className="mb-2 text-sm font-bold text-white">
              Latest Command
            </h2>
            {latestCommand ? (
              <div className="space-y-1 text-xs">
                <p className="font-mono font-semibold text-cyan-300">
                  {latestCommand.command}
                </p>
                <p className="text-slate-400">
                  Device:{" "}
                  <span className="font-mono text-slate-200">
                    {latestCommand.device_id}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {latestCommand.status} • {formatDate(latestCommand.created_at)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No recent device commands.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* POWER TELEMETRY */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Power Telemetry</h2>
            <p className="text-xs text-slate-400">Live power usage history</p>
          </div>
          <span className="text-[11px] text-slate-500">
            {powerData.length > 0 ? "Live" : "Awaiting telemetry stream"}
          </span>
        </div>

        <div className="h-48 w-full">
          {powerData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={powerData}>
                <defs>
                  <linearGradient id="powerFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} unit="W" />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="power"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  fill="url(#powerFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/40 text-xs text-slate-400">
              No power telemetry points recorded yet.
            </div>
          )}
        </div>
      </div>

      <AddDeviceModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onDeviceAdded={loadDashboard}
      />

      {currentHomeId && (
        <HomeAccessModal
          isOpen={isAccessModalOpen}
          onClose={() => setIsAccessModalOpen(false)}
          homeId={currentHomeId}
          homeName={currentHome?.name}
          onMembershipChanged={() => {
            void loadDashboard();
          }}
        />
      )}
    </div>
  );
}