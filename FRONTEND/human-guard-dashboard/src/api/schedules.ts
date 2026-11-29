import api from "./client";

// ============================================================
// TYPES
// ============================================================
export type RepeatValue = "ONCE" | "DAILY" | "WEEKDAYS" | "WEEKENDS";

export type Schedule = {
  id: string;
  name: string;
  device_id: string;
  action: "ON" | "OFF" | string;
  time: string;
  repeat: RepeatValue | string;
  active: boolean;
  last_run_at?: string | null;
  next_run_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CreateSchedulePayload = {
  name: string;
  device_id: string;
  action: "ON" | "OFF";
  time: string;
  repeat: RepeatValue;
  active: boolean;
};

export type UpdateSchedulePayload = Partial<CreateSchedulePayload>;

export type DeleteScheduleResponse = {
  success: boolean;
  message: string;
  schedule_id: string;
};

function normalizeTimeForBackend(timeStr: string): string {
  const trimmed = timeStr.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

// ============================================================
// GET ALL SCHEDULES
// ============================================================

export async function getSchedules(
  deviceId?: string
): Promise<Schedule[]> {
  const response = await api.get("/schedules/", {
    params: deviceId ? { device_id: deviceId } : undefined,
  });

  const data = Array.isArray(response.data)
    ? response.data
    : Array.isArray(response.data?.data)
      ? response.data.data
      : [];

  return data;
}

// ============================================================
// GET SINGLE SCHEDULE BY ID
// ============================================================

export async function getScheduleById(
  scheduleId: string
): Promise<Schedule> {
  const response = await api.get(`/schedules/${encodeURIComponent(scheduleId)}`);
  return response.data;
}

// ============================================================
// CREATE SCHEDULE
// ============================================================

export async function createSchedule(
  data: CreateSchedulePayload
): Promise<Schedule> {
  const payload: CreateSchedulePayload = {
    ...data,
    time: normalizeTimeForBackend(data.time),
  };
  const response = await api.post("/schedules/", payload);
  return response.data;
}

// ============================================================
// UPDATE SCHEDULE (PATCH)
// ============================================================

export async function updateSchedule(
  scheduleId: string,
  data: UpdateSchedulePayload
): Promise<Schedule> {
  const payload: UpdateSchedulePayload = {
    ...data,
    ...(data.time ? { time: normalizeTimeForBackend(data.time) } : {}),
  };
  const response = await api.patch(
    `/schedules/${encodeURIComponent(scheduleId)}`,
    payload
  );
  return response.data;
}

// ============================================================
// TOGGLE SCHEDULE
// ============================================================

export async function toggleSchedule(
  scheduleId: string
): Promise<Schedule> {
  const response = await api.patch(
    `/schedules/${encodeURIComponent(scheduleId)}/toggle`
  );
  return response.data;
}

// ============================================================
// DELETE SCHEDULE
// ============================================================

export async function deleteSchedule(
  scheduleId: string
): Promise<void> {
  await api.delete(`/schedules/${encodeURIComponent(scheduleId)}`);
}
