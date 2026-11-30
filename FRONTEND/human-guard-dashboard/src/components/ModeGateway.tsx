import React, { useState, useEffect } from "react";
import type { Device } from "../types";

export type AppMode = "pump" | "home" | null;

interface ModeGatewayProps {
  devices: Device[];
  onToggleDevice: (deviceId: string, nextState: "ON" | "OFF") => void | Promise<void>;
  onRequestSmartHomeSetup?: () => void;
}

function isPumpDeviceType(deviceType?: string): boolean {
  const normalized = deviceType?.trim().toUpperCase();
  return normalized === "PUMP" || normalized === "SMART_PUMP";
}

export const ModeGateway: React.FC<ModeGatewayProps> = ({
  devices,
  onToggleDevice,
  onRequestSmartHomeSetup,
}) => {
  const [mode, setMode] = useState<AppMode>(() => {
    const saved = localStorage.getItem("humantech_app_mode");
    return saved === "pump" || saved === "home" ? saved : null;
  });

  useEffect(() => {
    if (mode) {
      localStorage.setItem("humantech_app_mode", mode);
    } else {
      localStorage.removeItem("humantech_app_mode");
    }
  }, [mode]);

  const pumpDevices = devices.filter((d) => isPumpDeviceType(d.device_type));
  const homeDevices = devices.filter((d) => !isPumpDeviceType(d.device_type));

  // ১. মোড সিলেক্টর স্ক্রিন
  if (!mode) {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-6 md:p-8">
        <div className="mb-6 text-center">
          <span className="inline-block rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold text-cyan-300">
            HUMAN TECH CONTROL HUB
          </span>
          <h2 className="mt-2 text-xl font-bold text-white md:text-2xl">
            আপনার প্রয়োজন অনুযায়ী মোড নির্বাচন করুন
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Smart Pump দিয়ে দ্রুত শুরু করুন অথবা Smart Home-এর পুরো সিস্টেম দেখুন
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Smart Pump Card */}
          <button
            type="button"
            onClick={() => setMode("pump")}
            className="group rounded-2xl border border-cyan-500/35 bg-slate-950/70 p-6 text-left transition hover:border-cyan-400 hover:bg-slate-900"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-3xl">💧</span>
              <span className="rounded-full bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-300">
                {pumpDevices.length} Pump Unit(s)
              </span>
            </div>
            <h3 className="text-lg font-bold text-white group-hover:text-cyan-300">
              Smart Pump Automation
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              অটো অন/অফ, ওভারফ্লো প্রতিরোধ, ড্রাই-রান প্রোটেকশন এবং পানির ট্যাংকের লাইভ স্ট্যাটাস।
            </p>
          </button>

          {/* Smart Home Card */}
          <button
            type="button"
            onClick={() => setMode("home")}
            className="group rounded-2xl border border-amber-500/30 bg-slate-950/70 p-6 text-left transition hover:border-amber-400 hover:bg-slate-900"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-3xl">⚡</span>
              <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
                {homeDevices.length > 0
                  ? `${homeDevices.length} Home Device(s)`
                  : "Explore System"}
              </span>
            </div>
            <h3 className="text-lg font-bold text-white group-hover:text-amber-300">
              Smart Home System
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              রুমভিত্তিক লাইট, ফ্যান, এসি ও গিজার কন্ট্রোল, শিডিউল এবং সিকিউরিটি অটোমেশন।
            </p>
          </button>
        </div>
      </div>
    );
  }

  // ২. নির্বাচিত মোডের ভিউ + সুইচার বার
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-slate-900/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Active Mode:
          </span>
          <span className="text-sm font-bold text-white">
            {mode === "pump" ? "💧 Smart Pump" : "⚡ Smart Home"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode(mode === "pump" ? "home" : "pump")}
            className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
          >
            Switch to {mode === "pump" ? "Smart Home ⚡" : "Smart Pump 💧"}
          </button>
          <button
            type="button"
            onClick={() => setMode(null)}
            className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700"
          >
            Change Mode
          </button>
        </div>
      </div>

      {/* Smart Pump View */}
      {mode === "pump" && (
        <div className="rounded-2xl border border-cyan-500/25 bg-slate-900/60 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-white">
              Smart Pump Controllers ({pumpDevices.length})
            </h3>
            <p className="text-xs text-slate-400">
              পাম্প অন/অফ এবং কন্ট্রোলার স্ট্যাটাস
            </p>
          </div>

          {pumpDevices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center">
              <p className="text-xs font-medium text-slate-300">
                এই হোমে এখনো কোনো Smart Pump কন্ট্রোলার যুক্ত করা হয়নি।
              </p>
              <p className="mt-1 text-xs text-slate-400">
                + Add Device থেকে Device Type হিসেবে <b>PUMP</b> বা <b>SMART_PUMP</b> সিলেক্ট করে ডিভাইস যোগ করো।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {pumpDevices.map((pump) => {
                const isOnline = pump.status?.toLowerCase() === "online";
                const isOn = pump.state?.toUpperCase() === "ON";
                const idKey = pump.device_id || pump.id;

                return (
                  <div
                    key={idKey}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {pump.device_name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {idKey} • {isOnline ? "Online" : "Offline"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onToggleDevice(idKey, isOn ? "OFF" : "ON")}
                      className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                        isOn
                          ? "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                          : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                      }`}
                    >
                      {isOn ? "PUMP ON" : "PUMP OFF"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Smart Home View */}
      {mode === "home" && (
        <div className="rounded-2xl border border-amber-500/25 bg-slate-900/60 p-5">
          {homeDevices.length === 0 ? (
            <div className="mx-auto max-w-2xl rounded-2xl border border-amber-500/25 bg-slate-950/70 p-7 text-center">
              <h3 className="text-lg font-bold text-white">
                Human Tech Smart Home System
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                আপনার বাড়ির রুমভিত্তিক লাইট, ফ্যান, এসি ও গিজার কন্ট্রোল এবং অটোমেশন যুক্ত করতে চান? একই অ্যাকাউন্টে Smart Home সিস্টেম আপগ্রেড করা যাবে।
              </p>
              {onRequestSmartHomeSetup && (
                <button
                  type="button"
                  onClick={onRequestSmartHomeSetup}
                  className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  Smart Home সেটআপের জন্য যোগাযোগ করুন
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {homeDevices.map((dev) => {
                const isOnline = dev.status?.toLowerCase() === "online";
                const isOn = dev.state?.toUpperCase() === "ON";
                const idKey = dev.device_id || dev.id;

                return (
                  <div
                    key={idKey}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase text-amber-400">
                        {dev.device_type}
                      </span>
                      <p className="truncate text-sm font-semibold text-white">
                        {dev.device_name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {isOnline ? "Online" : "Offline"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onToggleDevice(idKey, isOn ? "OFF" : "ON")}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold ${
                        isOn
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-slate-800 text-slate-300"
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
      )}
    </div>
  );
};