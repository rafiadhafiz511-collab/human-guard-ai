import React, { useState, useEffect } from "react";
import type { Device } from "../types";

export type AppMode = "pump" | "home" | null;

interface ModeGatewayProps {
  devices: Device[];
  onToggleDevice: (
    deviceId: string,
    nextState: "ON" | "OFF"
  ) => void | Promise<void>;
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
      <div className="rounded-bento border border-theme-border bg-card p-6 shadow-soft md:p-8">
        <div className="mb-6 text-center">
          <span className="inline-block rounded-full border border-accent/30 bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent">
            HUMAN TECH CONTROL HUB
          </span>
          <h2 className="mt-2.5 text-xl font-bold tracking-tight text-text-main md:text-2xl">
            আপনার প্রয়োজন অনুযায়ী মোড নির্বাচন করুন
          </h2>
          <p className="mt-1 text-xs text-muted">
            Smart Pump দিয়ে দ্রুত শুরু করুন অথবা Smart Home-এর পুরো সিস্টেম দেখুন
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Smart Pump Card */}
          <button
            type="button"
            onClick={() => setMode("pump")}
            className="group rounded-bento border border-theme-border bg-elevated/70 p-6 text-left transition hover:border-sky-500/50 hover:bg-elevated"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-2xl">
                💧
              </span>
              <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-500">
                {pumpDevices.length} Pump Unit(s)
              </span>
            </div>
            <h3 className="text-lg font-bold text-text-main transition group-hover:text-sky-500">
              Smart Pump Automation
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              অটো অন/অফ, ওভারফ্লো প্রতিরোধ, ড্রাই-রান প্রোটেকশন এবং পানির ট্যাংকের লাইভ স্ট্যাটাস।
            </p>
          </button>

          {/* Smart Home Card */}
          <button
            type="button"
            onClick={() => setMode("home")}
            className="group rounded-bento border border-theme-border bg-elevated/70 p-6 text-left transition hover:border-accent/50 hover:bg-elevated"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-2xl">
                ⚡
              </span>
              <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                {homeDevices.length > 0
                  ? `${homeDevices.length} Home Device(s)`
                  : "Explore System"}
              </span>
            </div>
            <h3 className="text-lg font-bold text-text-main transition group-hover:text-accent">
              Smart Home System
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-muted">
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-bento border border-theme-border bg-card px-4 py-3 shadow-soft">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            Active Mode:
          </span>
          <span className="text-sm font-bold text-text-main">
            {mode === "pump" ? "💧 Smart Pump" : "⚡ Smart Home"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode(mode === "pump" ? "home" : "pump")}
            className="rounded-xl border border-accent/30 bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent transition hover:opacity-90"
          >
            Switch to {mode === "pump" ? "Smart Home ⚡" : "Smart Pump 💧"}
          </button>
          <button
            type="button"
            onClick={() => setMode(null)}
            className="rounded-xl border border-theme-border bg-elevated px-3 py-1.5 text-xs font-medium text-muted transition hover:text-text-main"
          >
            Change Mode
          </button>
        </div>
      </div>

      {/* Smart Pump View */}
      {mode === "pump" && (
        <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-text-main">
              Smart Pump Controllers ({pumpDevices.length})
            </h3>
            <p className="text-xs text-muted">
              পাম্প অন/অফ এবং কন্ট্রোলার স্ট্যাটাস
            </p>
          </div>

          {pumpDevices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-theme-border bg-elevated/50 p-6 text-center">
              <p className="text-xs font-medium text-text-main">
                এই হোমে এখনো কোনো Smart Pump কন্ট্রোলার যুক্ত করা হয়নি।
              </p>
              <p className="mt-1 text-xs text-muted">
                + Add Device থেকে Device Type হিসেবে <b>PUMP</b> বা{" "}
                <b>SMART_PUMP</b> সিলেক্ট করে ডিভাইস যোগ করো।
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
                    className={`flex items-center justify-between gap-3 rounded-xl border p-4 transition ${
                      isOn
                        ? "border-sky-500/40 bg-sky-500/10"
                        : "border-theme-border bg-elevated/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-text-main">
                        {pump.device_name}
                      </p>
                      <p className="font-mono text-[11px] text-muted">
                        {idKey} • {isOnline ? "Online" : "Offline"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void onToggleDevice(idKey, isOn ? "OFF" : "ON")
                      }
                      className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                        isOn
                          ? "bg-sky-500 text-white shadow-sm hover:bg-sky-400"
                          : "border border-theme-border bg-card text-muted hover:text-text-main"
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
        <div className="rounded-bento border border-theme-border bg-card p-5 shadow-soft">
          {homeDevices.length === 0 ? (
            <div className="mx-auto max-w-2xl rounded-2xl border border-theme-border bg-elevated/70 p-7 text-center">
              <h3 className="text-lg font-bold text-text-main">
                Human Tech Smart Home System
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                আপনার বাড়ির রুমভিত্তিক লাইট, ফ্যান, এসি ও গিজার কন্ট্রোল এবং অটোমেশন যুক্ত করতে চান? একই অ্যাকাউন্টে Smart Home সিস্টেম আপগ্রেড করা যাবে।
              </p>
              {onRequestSmartHomeSetup && (
                <button
                  type="button"
                  onClick={onRequestSmartHomeSetup}
                  className="mt-4 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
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
                    className={`flex items-center justify-between gap-3 rounded-xl border p-4 transition ${
                      isOn
                        ? "border-accent/40 bg-accent-soft/60"
                        : "border-theme-border bg-elevated/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-accent uppercase">
                        {dev.device_type}
                      </span>
                      <p className="truncate text-sm font-semibold text-text-main">
                        {dev.device_name}
                      </p>
                      <p className="text-[11px] text-muted">
                        {isOnline ? "Online" : "Offline"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void onToggleDevice(idKey, isOn ? "OFF" : "ON")
                      }
                      className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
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
      )}
    </div>
  );
};