import { useEffect, useState } from "react";
import { useHomeContext } from "../contexts/HomeContext";
import {
  createRoom,
  deleteRoom,
  getHomeRooms,
  getRoomDevices,
  updateRoom,
} from "../api/rooms";
import type { Room, RoomDevice } from "../types";

export default function Rooms() {
  const { currentHomeId, currentHome, loading: homeLoading } = useHomeContext();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomDevices, setRoomDevices] = useState<Record<string, RoomDevice[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [newRoomName, setNewRoomName] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const [expandedRoomId, setExpandedRoomId] = useState<string | null>(null);
  const [loadingDevices, setLoadingDevices] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState("");

  const loadRooms = async () => {
    if (!currentHomeId) {
      setRooms([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await getHomeRooms(currentHomeId);
      setRooms(data);
    } catch (err) {
      console.error("[ROOMS] Failed to load rooms:", err);
      setError("Failed to load rooms from server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (homeLoading) return;
    void loadRooms();
  }, [currentHomeId, homeLoading]);

  const handleCreateRoom = async () => {
    const name = newRoomName.trim();
    if (!name) {
      setActionError("Room name is required.");
      return;
    }
    if (!currentHomeId) {
      setActionError("No home selected.");
      return;
    }

    try {
      setCreating(true);
      setActionError("");
      const room = await createRoom(currentHomeId, { name });
      setRooms((current) =>
        [...current, room].sort((a, b) => a.name.localeCompare(b.name))
      );
      setNewRoomName("");
    } catch (err) {
      console.error("[ROOMS] Failed to create room:", err);
      setActionError("Failed to create new room.");
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (room: Room) => {
    setEditingRoomId(room.id);
    setEditingName(room.name);
    setActionError("");
  };

  const cancelEditing = () => {
    setEditingRoomId(null);
    setEditingName("");
  };

  const handleUpdateRoom = async (roomId: string) => {
    const name = editingName.trim();
    if (!name) {
      setActionError("Room name is required.");
      return;
    }
    if (!currentHomeId) return;

    try {
      setActionError("");
      const updatedRoom = await updateRoom(currentHomeId, roomId, { name });
      setRooms((current) =>
        current
          .map((room) => (room.id === roomId ? updatedRoom : room))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      cancelEditing();
    } catch (err) {
      console.error("[ROOMS] Failed to update room:", err);
      setActionError("Failed to rename room.");
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!currentHomeId) return;
    try {
      setActionError("");
      await deleteRoom(currentHomeId, roomId);
      setRooms((current) => current.filter((r) => r.id !== roomId));
      if (expandedRoomId === roomId) setExpandedRoomId(null);
    } catch (err) {
      console.error("[ROOMS] Failed to delete room:", err);
      setActionError("Failed to delete room.");
    }
  };

  const toggleRoomDevices = async (roomId: string) => {
    if (expandedRoomId === roomId) {
      setExpandedRoomId(null);
      return;
    }

    setExpandedRoomId(roomId);
    if (!currentHomeId || roomDevices[roomId]) return;

    try {
      setLoadingDevices((prev) => ({ ...prev, [roomId]: true }));
      const response = await getRoomDevices(currentHomeId, roomId);
      const devices = Array.isArray(response)
        ? response
        : response?.devices ?? [];
      setRoomDevices((prev) => ({ ...prev, [roomId]: devices }));
    } catch (err) {
      console.error("[ROOMS] Failed to load room devices:", err);
      setRoomDevices((prev) => ({ ...prev, [roomId]: [] }));
    } finally {
      setLoadingDevices((prev) => ({ ...prev, [roomId]: false }));
    }
  };

  const totalLoadedDevices = Object.values(roomDevices).reduce(
    (sum, list) => sum + list.length,
    0
  );

  if (homeLoading || loading) {
    return <div className="p-6 text-sm text-slate-400">Loading rooms...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-5 md:p-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-cyan-400 uppercase">
            Home Infrastructure • {currentHome?.name ?? "No Home Selected"}
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-white md:text-2xl">
            Room Management
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Organize smart devices by physical room and manage assignments.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-right">
          <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            Rooms
          </p>
          <p className="text-xl font-bold text-cyan-300">{rooms.length}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
        <h2 className="text-sm font-bold text-white">Create New Room</h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Add a physical location to your home
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={newRoomName}
            onChange={(e) => setNewRoomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleCreateRoom();
            }}
            placeholder="e.g. Living Room"
            className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            disabled={creating || !newRoomName.trim()}
            onClick={() => void handleCreateRoom()}
            className="rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            {creating ? "Adding..." : "Add Room"}
          </button>
        </div>

        {actionError && (
          <p className="mt-2.5 text-xs text-rose-400">{actionError}</p>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!currentHomeId ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center text-xs text-slate-400">
          Select or create a home from the sidebar to manage rooms.
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center text-xs text-slate-400">
          No rooms created yet. Add your first room above.
        </div>
      ) : (
        <div className="space-y-4">
          {rooms.map((room) => {
            const isEditing = editingRoomId === room.id;
            const isExpanded = expandedRoomId === room.id;
            const devicesInRoom = roomDevices[room.id] ?? [];
            const isLoadingRoomDevices = loadingDevices[room.id] ?? false;

            return (
              <div
                key={room.id}
                className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-base text-cyan-300">
                      ⌂
                    </div>
                    <div>
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="rounded-lg border border-cyan-400 bg-slate-950 px-2.5 py-1 text-sm font-semibold text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleUpdateRoom(room.id)}
                            className="rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-bold text-slate-950"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <h3 className="text-sm font-bold text-white">
                            {room.name}
                          </h3>
                          <p className="font-mono text-[10px] text-slate-500">
                            {room.id}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <span className="rounded-full border border-slate-800 bg-slate-950 px-3 py-1 text-[11px] font-semibold text-slate-300">
                    {roomDevices[room.id]
                      ? `${devicesInRoom.length} ${
                          devicesInRoom.length === 1 ? "device" : "devices"
                        }`
                      : "Devices"}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEditing(room)}
                      className="rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:bg-slate-800"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoom(room.id)}
                      className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
                    >
                      Delete
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleRoomDevices(room.id)}
                    className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
                  >
                    {isExpanded ? "Hide Devices" : "View Devices"}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                    {isLoadingRoomDevices ? (
                      <p className="text-xs text-cyan-400">
                        Loading assigned devices...
                      </p>
                    ) : devicesInRoom.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No devices assigned. Assign devices from the Devices page.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-800/80">
                        {devicesInRoom.map((device) => {
                          const isOnline =
                            device.status?.toLowerCase() === "online";
                          return (
                            <div
                              key={device.device_id}
                              className="flex items-center justify-between py-2 first:pt-0 last:pb-0"
                            >
                              <div>
                                <p className="text-xs font-bold text-white">
                                  {device.device_name}
                                </p>
                                <p className="font-mono text-[10px] text-slate-400">
                                  {device.device_id}
                                </p>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  isOnline
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isOnline ? "bg-emerald-400" : "bg-slate-500"
                                  }`}
                                />
                                {isOnline ? "ONLINE" : "OFFLINE"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        {rooms.length} {rooms.length === 1 ? "room" : "rooms"} •{" "}
        {totalLoadedDevices} loaded{" "}
        {totalLoadedDevices === 1 ? "device" : "devices"}
      </p>
    </div>
  );
}
