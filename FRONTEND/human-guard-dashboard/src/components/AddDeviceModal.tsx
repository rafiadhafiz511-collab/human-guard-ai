import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import api from "../api/client";
import { useHomeContext } from "../contexts/HomeContext";

interface AddDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeviceAdded: () => void;
}

type DeviceTypeOption =
  | "SMART_DEVICE"
  | "PUMP"
  | "SMART_PUMP"
  | "LIGHT"
  | "CAMERA"
  | "FAN";

export default function AddDeviceModal({
  isOpen,
  onClose,
  onDeviceAdded,
}: AddDeviceModalProps) {
  const { currentHomeId, currentHome } = useHomeContext();

  const [deviceName, setDeviceName] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [deviceType, setDeviceType] =
    useState<DeviceTypeOption>("SMART_DEVICE");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setError("");
      setLoading(false);
    }
  }, [isOpen]);

  function handleClose() {
    if (loading) {
      return;
    }
    setError("");
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = deviceName.trim();
    const trimmedDeviceId = deviceId.trim();

    if (!trimmedName) {
      setError("Device name is required.");
      return;
    }

    if (!trimmedDeviceId) {
      setError("Device ID is required.");
      return;
    }

    if (!currentHomeId) {
      setError("Please select a home before adding a device.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const registerResponse = await api.post("/devices/register", {
        device_id: trimmedDeviceId,
        device_name: trimmedName,
        device_type: deviceType,
      });

      console.log("[DEVICE] Registration response:", registerResponse.data);

      await api.post(
        `/homes/${encodeURIComponent(currentHomeId)}/devices/${encodeURIComponent(
          trimmedDeviceId
        )}`
      );

      console.log(
        "[DEVICE] Assigned to home:",
        currentHome?.name ?? currentHomeId
      );

      setDeviceName("");
      setDeviceId("");
      setDeviceType("SMART_DEVICE");

      onDeviceAdded();
      onClose();
    } catch (error: unknown) {
      console.error("[DEVICE] Add device failed:", error);

      const axiosError = error as {
        response?: {
          data?: {
            detail?: string;
            message?: string;
          };
        };
      };

      const serverMessage =
        axiosError.response?.data?.detail ||
        axiosError.response?.data?.message;

      setError(serverMessage || "Failed to add device. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-device-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-bento border border-theme-border bg-card text-text-main shadow-soft">
        {/* HEADER */}
        <div className="border-b border-theme-border px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="add-device-title"
                className="text-xl font-bold tracking-tight text-text-main"
              >
                Add New Device
              </h2>
              <p className="mt-1 text-xs text-muted">
                Register a Human Tech IoT device.
              </p>
              {currentHome && (
                <p className="mt-2 font-mono text-[10px] font-semibold text-accent">
                  HOME: {currentHome.name}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              aria-label="Close dialog"
              className="rounded-xl p-2 text-muted transition hover:bg-elevated hover:text-text-main disabled:cursor-not-allowed disabled:opacity-40"
            >
              ✕
            </button>
          </div>
        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* DEVICE NAME */}
          <div>
            <label
              htmlFor="device-name"
              className="block text-xs font-semibold tracking-wider text-muted uppercase"
            >
              Device Name
            </label>
            <input
              id="device-name"
              type="text"
              autoComplete="off"
              required
              value={deviceName}
              onChange={(event) => setDeviceName(event.target.value)}
              disabled={loading}
              placeholder="Main Water Pump"
              className="mt-2 w-full rounded-xl border border-theme-border bg-elevated px-3.5 py-2.5 text-sm text-text-main outline-none transition placeholder:text-muted focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          {/* DEVICE ID */}
          <div>
            <label
              htmlFor="device-id"
              className="block text-xs font-semibold tracking-wider text-muted uppercase"
            >
              Device Unique ID
            </label>
            <input
              id="device-id"
              type="text"
              autoComplete="off"
              required
              value={deviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              disabled={loading}
              placeholder="HT-PUMP-005"
              className="mt-2 w-full rounded-xl border border-theme-border bg-elevated px-3.5 py-2.5 font-mono text-sm text-text-main outline-none transition placeholder:text-muted focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="mt-1.5 text-[11px] text-muted">
              Enter the unique ID programmed into the device.
            </p>
          </div>

          {/* DEVICE TYPE */}
          <div>
            <label
              htmlFor="device-type"
              className="block text-xs font-semibold tracking-wider text-muted uppercase"
            >
              Device Type
            </label>
            <select
              id="device-type"
              value={deviceType}
              onChange={(event) =>
                setDeviceType(event.target.value as DeviceTypeOption)
              }
              disabled={loading}
              className="mt-2 w-full rounded-xl border border-theme-border bg-elevated px-3.5 py-2.5 text-sm text-text-main outline-none transition focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="SMART_DEVICE">Smart Device</option>
              <option value="PUMP">Pump</option>
              <option value="SMART_PUMP">Smart Pump</option>
              <option value="LIGHT">Light</option>
              <option value="CAMERA">Camera</option>
              <option value="FAN">Fan</option>
            </select>
          </div>

          {/* ERROR */}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500"
            >
              {error}
            </div>
          )}

          {/* ACTIONS */}
          <div className="flex justify-end gap-3 border-t border-theme-border pt-5">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="rounded-xl border border-theme-border bg-elevated px-4 py-2.5 text-xs font-semibold text-muted transition hover:text-text-main disabled:cursor-not-allowed disabled:opacity-40"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={
                loading ||
                !deviceName.trim() ||
                !deviceId.trim() ||
                !currentHomeId
              }
              className="rounded-xl bg-accent px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading ? "Adding..." : "Add Device"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}