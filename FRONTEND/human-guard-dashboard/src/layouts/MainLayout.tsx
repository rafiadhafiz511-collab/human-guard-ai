import { useState, type FormEvent } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";

import { useAuthContext } from "../contexts/AuthContext";
import { useHomeContext } from "../contexts/HomeContext";

const navigationItems = [
  { name: "Dashboard", path: "/", icon: "⌂" },
  { name: "Devices", path: "/devices", icon: "▣" },
  { name: "Rooms", path: "/rooms", icon: "▤" },
  { name: "Schedules", path: "/schedules", icon: "⏰" },
  { name: "Analytics", path: "/analytics", icon: "▥" },
  { name: "Activity", path: "/activity", icon: "◷" },
  { name: "Settings", path: "/settings", icon: "⚙" },
];

export default function MainLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showCreateHome, setShowCreateHome] = useState(false);
  const [newHomeName, setNewHomeName] = useState("");
  const [creatingHome, setCreatingHome] = useState(false);
  const [createHomeError, setCreateHomeError] = useState("");

  const location = useLocation();
  const { user, logout } = useAuthContext();
  const {
    homes,
    currentHome,
    currentHomeId,
    loading: homesLoading,
    switchHome,
    addHome,
  } = useHomeContext();

  async function handleCreateHome(event: FormEvent) {
    event.preventDefault();
    const trimmed = newHomeName.trim();
    if (!trimmed) {
      setCreateHomeError("Home name is required");
      return;
    }

    try {
      setCreatingHome(true);
      setCreateHomeError("");
      await addHome(trimmed);
      setNewHomeName("");
      setShowCreateHome(false);
    } catch (err: any) {
      setCreateHomeError(
        err?.response?.data?.detail ||
          err?.message ||
          "Failed to create home"
      );
    } finally {
      setCreatingHome(false);
    }
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-950 font-sans text-slate-100">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden w-64 flex-col border-r border-slate-800/80 bg-slate-900/70 backdrop-blur-xl md:flex">
        {/* BRAND */}
        <div className="flex h-16 items-center border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-base font-bold text-cyan-400 ring-1 ring-cyan-400/30">
              ⚡
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">
                Human Tech
              </h1>
              <p className="text-[10px] font-medium tracking-wider text-cyan-400/80 uppercase">
                Smart Home AI
              </p>
            </div>
          </div>
        </div>

        {/* ACTIVE HOME */}
        <div className="border-b border-slate-800/80 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Active Home
            </span>
            <button
              type="button"
              onClick={() => {
                setShowCreateHome((prev) => !prev);
                setCreateHomeError("");
              }}
              className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
            >
              {showCreateHome ? "Close" : "+ New"}
            </button>
          </div>

          {homesLoading ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs text-cyan-400">
              Loading homes...
            </div>
          ) : homes.length === 0 ? (
            <form
              onSubmit={handleCreateHome}
              className="space-y-2 rounded-xl border border-dashed border-cyan-500/30 bg-cyan-500/5 p-3"
            >
              <p className="text-xs text-slate-300">
                Create your home to get started:
              </p>
              <input
                type="text"
                value={newHomeName}
                onChange={(e) => {
                  setNewHomeName(e.target.value);
                  setCreateHomeError("");
                }}
                placeholder="e.g. Main Home"
                disabled={creatingHome}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none placeholder:text-slate-500 focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={creatingHome || !newHomeName.trim()}
                className="w-full rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
              >
                {creatingHome ? "Creating..." : "Create Home"}
              </button>
              {createHomeError && (
                <p className="text-[11px] text-rose-400">
                  {createHomeError}
                </p>
              )}
            </form>
          ) : (
            <>
              <select
                value={currentHomeId ?? ""}
                onChange={(event) => switchHome(event.target.value)}
                className="w-full cursor-pointer rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-xs font-semibold text-white outline-none transition focus:border-cyan-400"
              >
                {homes.map((home) => (
                  <option
                    key={home.id}
                    value={home.id}
                    className="bg-slate-900 text-white"
                  >
                    {home.name}
                  </option>
                ))}
              </select>

              {showCreateHome && (
                <form
                  onSubmit={handleCreateHome}
                  className="mt-2 space-y-2 rounded-xl border border-slate-800 bg-slate-950/80 p-2.5"
                >
                  <input
                    type="text"
                    value={newHomeName}
                    onChange={(e) => {
                      setNewHomeName(e.target.value);
                      setCreateHomeError("");
                    }}
                    placeholder="New home name..."
                    disabled={creatingHome}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none placeholder:text-slate-500 focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={creatingHome || !newHomeName.trim()}
                    className="w-full rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {creatingHome ? "Creating..." : "Save Home"}
                  </button>
                  {createHomeError && (
                    <p className="text-[11px] text-rose-400">
                      {createHomeError}
                    </p>
                  )}
                </form>
              )}
            </>
          )}

          {currentHome && (
            <p className="mt-1.5 truncate font-mono text-[10px] text-slate-500">
              {currentHome.name}
            </p>
          )}
        </div>

        {/* NAVIGATION */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navigationItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`}
              >
                <span className="w-5 text-center text-base">
                  {item.icon}
                </span>
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* USER PROFILE */}
        <div className="border-t border-slate-800/80 p-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-xs font-bold text-cyan-300">
                {(user?.name || user?.email || "U")
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {user?.name || user?.email || "User"}
                </p>
                <p className="text-[10px] text-emerald-400">
                  ● Online
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="rounded-lg border border-slate-700/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="flex h-full flex-1 flex-col overflow-hidden">
        {/* MOBILE HEADER */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/80 px-4 backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-2">
            <span className="text-base text-cyan-400">⚡</span>
            <span className="text-sm font-bold text-white">
              Human Tech
            </span>
            {currentHome && (
              <span className="max-w-[130px] truncate rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                {currentHome.name}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs text-slate-200"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? "✕" : "☰"}
          </button>
        </header>

        {/* MOBILE MENU */}
        {mobileMenuOpen && (
          <div className="absolute inset-x-0 top-14 z-50 space-y-2 border-b border-slate-800 bg-slate-950/95 p-4 backdrop-blur-2xl md:hidden">
            {homes.length > 0 && (
              <div className="pb-2">
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Active Home
                </label>
                <select
                  value={currentHomeId ?? ""}
                  onChange={(event) => switchHome(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none"
                >
                  {homes.map((home) => (
                    <option key={home.id} value={home.id}>
                      {home.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {navigationItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                    isActive
                      ? "bg-cyan-500/15 text-cyan-300"
                      : "text-slate-300 hover:bg-slate-800/60"
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.name}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={logout}
              className="mt-2 w-full rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-left text-sm font-medium text-rose-300"
            >
              Logout
            </button>
          </div>
        )}

        {/* CONTENT */}
        <main className="flex-1 overflow-y-auto bg-slate-950">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
