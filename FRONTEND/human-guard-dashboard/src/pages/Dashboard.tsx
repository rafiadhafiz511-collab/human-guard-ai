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

  const handleToggleDevice = async (
    deviceId: string,
    nextState: "ON" | "OFF"
  ) => {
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
      <div className="flex flex-col justify-between gap-4 rounded-bento border border-theme-border bg-card p-5 shadow-soft sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-text-main md:text-2xl">
              {currentHome ? currentHome.name : "Smart Home Overview"}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              MQTT Live
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Clean control hub for your rooms, connected devices, and automation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsAccessModalOpen(true)}
            disabled={!currentHomeId}
            className="rounded-xl border border-accent/35 bg-accent-soft px-3.5 py-2 text-xs font-semibold text-accent transition hover:opacity-90 disabled:opacity-50"
          >
            QR & Members
          </button>
          <Link
            to="/rooms"
            className="rounded-xl border border-theme-border bg-elevated px-3.5 py-2 text-xs font-semibold text-text-main transition hover:border-accent/40"
          >
            Manage Rooms
          </Link>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
          >
            <span>+</span>
            <span>Add Device</span>
          </button>
        </div>
      </div>

      {/* ERROR BANNER */}
      {error && (
        <div className="flex items-center justify-between gap-4 rounded-bento border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="rounded-lg bg-rose-500/20 px-3 py-1 font-semibold hover:bg-rose-500/30"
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

      {/* BENTO STATS ROW */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
          <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            Devices Online
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-text-main">
              {loading
                ? "—"
                : `${formatNumber(onlineDevices)} / ${formatNumber(totalDevices)}`}
            </span>
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
              {totalDevices > 0
                ? `${Math.round((onlineDevices / totalDevices) * 100)}% ready`
                : "No devices"}
            </span>
          </div>
        </div>

        <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
          <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            Rooms Configured
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-accent">
              {loading ? "—" : formatNumber(rooms.length)}
            </span>
            <Link
              to="/rooms"
              className="text-xs font-semibold text-accent hover:underline"
            >
              View rooms →
            </Link>
          </div>
        </div>

        <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
          <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            Commands Processed
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-text-main">
              {loading ? "—" : formatNumber(totalCommands)}
            </span>
            <span className="text-xs font-medium text-muted">
              {stats?.commands ? `${stats.commands.completed} done` : "Live sync"}
            </span>
          </div>
        </div>
      </div>

      {/* QUICK SCENES */}
      <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
        <div className="mb-3.5 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-text-main">Quick Scenes</h2>
            <p className="text-[11px] text-muted">
              One-tap automation presets for your home
            </p>
          </div>
          {quickScene && (
            <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              Triggered: {quickScene}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              icon: "🚨",
              label: "Emergency Off",
              value: "Emergency Off",
              tint: "hover:border-rose-500/40 hover:bg-rose-500/10",
            },
            {
              icon: "🌙",
              label: "Night Mode",
              value: "Night Mode",
              tint: "hover:border-indigo-500/40 hover:bg-indigo-500/10",
            },
            {
              icon: "🛡️",
              label: "Away Guard",
              value: "Away Guard",
              tint: "hover:border-amber-500/40 hover:bg-amber-500/10",
            },
            {
              icon: "💧",
              label: "Smart Pump",
              value: "Smart Pump",
              tint: "hover:border-sky-500/40 hover:bg-sky-500/10",
            },
          ].map((scene) => (
            <button
              key={scene.value}
              type="button"
              onClick={() => handleSceneTrigger(scene.value)}
              className={`flex items-center gap-2.5 rounded-xl border border-theme-border bg-elevated/70 px-3.5 py-3 text-left text-xs font-semibold text-text-main transition ${scene.tint}`}
            >
              <span className="text-base">{scene.icon}</span>
              <span>{scene.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* DEVICES & ROOMS SNAPSHOT */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* TACTILE DEVICE TILES */}
        <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-text-main">
                Connected Devices
              </h2>
              <p className="text-xs text-muted">
                Quick switch controls & live node status
              </p>
            </div>
            <Link
              to="/devices"
              className="text-xs font-semibold text-accent hover:underline"
            >
              All devices ({devices.length}) →
            </Link>
          </div>

          {devices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-theme-border bg-elevated/50 p-7 text-center">
              <p className="text-xs text-muted">
                No devices found for this home yet.
              </p>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="mt-3 rounded-xl bg-accent-soft px-3.5 py-2 text-xs font-semibold text-accent transition hover:opacity-85"
              >
                + Add your first device
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {devices.slice(0, 6).map((device) => {
                const targetId = device.device_id || device.id;
                const online = device.status?.toLowerCase() === "online";
                const isOn = device.state?.toUpperCase() === "ON";
                return (
                  <div
                    key={targetId}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                      isOn
                        ? "border-accent/40 bg-accent-soft/60"
                        : "border-theme-border bg-elevated/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            online ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                          title={online ? "Online" : "Offline"}
                        />
                        <p className="truncate text-sm font-semibold text-text-main">
                          {device.device_name}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {device.device_id} • {device.device_type}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleDevice(targetId, isOn ? "OFF" : "ON")
                      }
                      className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                        isOn
                          ? "bg-accent text-white shadow-sm"
                          : "border border-theme-border bg-card text-muted hover:text-text-main"
                      }`}
                    >
                      {isOn ? "ON" : "OFF"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ROOMS & LATEST ACTIVITY */}
        <div className="space-y-5">
          <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-text-main">Rooms</h2>
              <Link
                to="/rooms"
                className="text-xs font-semibold text-accent hover:underline"
              >
                Manage →
              </Link>
            </div>

            {rooms.length === 0 ? (
              <p className="text-xs text-muted">
                No rooms added yet. Create rooms to organize devices.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {rooms.map((room) => (
                  <span
                    key={room.id}
                    className="rounded-xl border border-theme-border bg-elevated px-3 py-1.5 text-xs font-medium text-text-main"
                  >
                    {room.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
            <h2 className="mb-2.5 text-sm font-bold text-text-main">
              Latest Command
            </h2>
            {latestCommand ? (
              <div className="space-y-1.5 rounded-xl border border-theme-border bg-elevated/60 p-3 text-xs">
                <p className="font-mono font-bold text-accent">
                  {latestCommand.command}
                </p>
                <p className="text-muted">
                  Device:{" "}
                  <span className="font-mono text-text-main">
                    {latestCommand.device_id}
                  </span>
                </p>
                <p className="text-[11px] text-muted">
                  {latestCommand.status} •{" "}
                  {formatDate(latestCommand.created_at)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted">No recent device commands.</p>
            )}
          </div>
        </div>
      </div>

      {/* POWER TELEMETRY */}
      <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-text-main">
              Power Telemetry
            </h2>
            <p className="text-xs text-muted">Live power usage history</p>
          </div>
          <span className="rounded-full border border-theme-border bg-elevated px-2.5 py-0.5 text-[11px] font-medium text-muted">
            {powerData.length > 0 ? "Live" : "Awaiting telemetry stream"}
          </span>
        </div>

        <div className="h-48 w-full">
          {powerData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={powerData}>
                <defs>
                  <linearGradient id="powerFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--accent)"
                      stopOpacity={0.35}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--accent)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-color)"
                />
                <XAxis
                  dataKey="time"
                  stroke="var(--text-muted)"
                  fontSize={11}
                />
                <YAxis
                  stroke="var(--text-muted)"
                  fontSize={11}
                  unit="W"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-color)",
                    color: "var(--text-main)",
                    borderRadius: "0.75rem",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="power"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  fill="url(#powerFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-theme-border bg-elevated/40 text-xs text-muted">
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