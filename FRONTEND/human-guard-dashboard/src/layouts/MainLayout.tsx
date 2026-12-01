import { useEffect, useState, type FormEvent } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";

import { useAuthContext } from "../contexts/AuthContext";
import { useHomeContext } from "../contexts/HomeContext";

const THEME_STORAGE_KEY = "ht_ui_theme";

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
  const [theme, setTheme] = useState<string>(() => {
    return (
      document.documentElement.getAttribute("data-theme") ||
      localStorage.getItem(THEME_STORAGE_KEY) ||
      "light"
    );
  });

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

  useEffect(() => {
    const syncTheme = () => {
      const current =
        document.documentElement.getAttribute("data-theme") || "light";
      setTheme(current);
    };
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const toggleLightDark = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", nextTheme);
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    setTheme(nextTheme);
  };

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
    <div className="flex h-screen overflow-hidden bg-main font-sans text-text-main transition-colors duration-200">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden w-64 flex-col border-r border-theme-border bg-card/95 backdrop-blur-xl md:flex">
        {/* BRAND + THEME TOGGLE */}
        <div className="flex h-16 items-center justify-between border-b border-theme-border px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-base font-bold text-accent ring-1 ring-accent/25">
              ⚡
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-text-main">
                Human Tech
              </h1>
              <p className="text-[10px] font-semibold tracking-wider text-accent uppercase">
                Smart Home AI
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLightDark}
            title={
              theme === "light"
                ? "Switch to Dark Mode"
                : "Switch to Light Mode"
            }
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-theme-border bg-elevated text-xs text-text-main transition hover:border-accent/50 hover:text-accent"
          >
            {theme === "light" ? "🌙" : "☀️"}
          </button>
        </div>

        {/* ACTIVE HOME */}
        <div className="border-b border-theme-border p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-muted uppercase">
              Active Home
            </span>
            <button
              type="button"
              onClick={() => {
                setShowCreateHome((prev) => !prev);
                setCreateHomeError("");
              }}
              className="rounded-lg border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent transition hover:opacity-85"
            >
              {showCreateHome ? "Close" : "+ New"}
            </button>
          </div>

          {homesLoading ? (
            <div className="rounded-xl border border-theme-border bg-elevated px-3 py-2.5 text-xs text-accent">
              Loading homes...
            </div>
          ) : homes.length === 0 ? (
            <form
              onSubmit={handleCreateHome}
              className="space-y-2 rounded-xl border border-dashed border-accent/40 bg-accent-soft/50 p-3"
            >
              <p className="text-xs text-text-main">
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
                className="w-full rounded-lg border border-theme-border bg-card px-2.5 py-1.5 text-xs text-text-main outline-none placeholder:text-muted focus:border-accent"
              />
              <button
                type="submit"
                disabled={creatingHome || !newHomeName.trim()}
                className="w-full rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {creatingHome ? "Creating..." : "Create Home"}
              </button>
              {createHomeError && (
                <p className="text-[11px] text-rose-500">{createHomeError}</p>
              )}
            </form>
          ) : (
            <>
              <select
                value={currentHomeId ?? ""}
                onChange={(event) => switchHome(event.target.value)}
                className="w-full cursor-pointer rounded-xl border border-theme-border bg-elevated px-3 py-2 text-xs font-semibold text-text-main outline-none transition focus:border-accent"
              >
                {homes.map((home) => (
                  <option
                    key={home.id}
                    value={home.id}
                    className="bg-card text-text-main"
                  >
                    {home.name}
                  </option>
                ))}
              </select>

              {showCreateHome && (
                <form
                  onSubmit={handleCreateHome}
                  className="mt-2 space-y-2 rounded-xl border border-theme-border bg-elevated p-2.5"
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
                    className="w-full rounded-lg border border-theme-border bg-card px-2.5 py-1.5 text-xs text-text-main outline-none placeholder:text-muted focus:border-accent"
                  />
                  <button
                    type="submit"
                    disabled={creatingHome || !newHomeName.trim()}
                    className="w-full rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    {creatingHome ? "Creating..." : "Save Home"}
                  </button>
                  {createHomeError && (
                    <p className="text-[11px] text-rose-500">
                      {createHomeError}
                    </p>
                  )}
                </form>
              )}
            </>
          )}

          {currentHome && (
            <p className="mt-1.5 truncate font-mono text-[10px] text-muted">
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
                    ? "bg-accent-soft font-semibold text-accent ring-1 ring-accent/25"
                    : "text-muted hover:bg-elevated hover:text-text-main"
                }`}
              >
                <span className="w-5 text-center text-base">{item.icon}</span>
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* USER PROFILE */}
        <div className="border-t border-theme-border p-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-theme-border bg-elevated/80 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-xs font-bold text-accent">
                {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-text-main">
                  {user?.name || user?.email || "User"}
                </p>
                <p className="text-[10px] font-medium text-emerald-500">
                  ● Online
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="rounded-lg border border-theme-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="flex h-full flex-1 flex-col overflow-hidden">
        {/* MOBILE HEADER */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-theme-border bg-card/95 px-4 backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-2">
            <span className="text-base text-accent">⚡</span>
            <span className="text-sm font-bold text-text-main">Human Tech</span>
            {currentHome && (
              <span className="max-w-[130px] truncate rounded-md bg-elevated px-2 py-0.5 text-[10px] text-muted">
                {currentHome.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLightDark}
              className="rounded-lg border border-theme-border bg-elevated px-2.5 py-1 text-xs text-text-main"
              aria-label="Toggle theme"
            >
              {theme === "light" ? "🌙" : "☀️"}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="rounded-lg border border-theme-border bg-elevated px-2.5 py-1 text-xs text-text-main"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? "✕" : "☰"}
            </button>
          </div>
        </header>

        {/* MOBILE MENU */}
        {mobileMenuOpen && (
          <div className="absolute inset-x-0 top-14 z-50 space-y-2 border-b border-theme-border bg-card/98 p-4 shadow-soft backdrop-blur-2xl md:hidden">
            {homes.length > 0 && (
              <div className="pb-2">
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-muted uppercase">
                  Active Home
                </label>
                <select
                  value={currentHomeId ?? ""}
                  onChange={(event) => switchHome(event.target.value)}
                  className="w-full rounded-xl border border-theme-border bg-elevated px-3 py-2 text-xs font-semibold text-text-main outline-none"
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
                      ? "bg-accent-soft font-semibold text-accent"
                      : "text-muted hover:bg-elevated hover:text-text-main"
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
              className="mt-2 w-full rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-left text-sm font-medium text-rose-500"
            >
              Logout
            </button>
          </div>
        )}

        {/* CONTENT */}
        <main className="flex-1 overflow-y-auto bg-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}