"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getApiUrl } from "@/lib/backend-url";

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at?: string | null;
  event_type: "task" | "document" | "procurement" | "maintenance" | "meeting";
  status: string;
  source_url: string;
  all_day?: boolean;
  video_url?: string | null;
}

export interface CalendarParticipant {
  id: string;
  name: string;
}

export interface CalendarActionState {
  error?: string;
  success?: boolean;
}

async function getAccessToken() {
  return (await cookies()).get("access_token")?.value;
}

async function getError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => ({}));
  if (body && typeof body === "object" && "detail" in body && typeof body.detail === "string") {
    return body.detail;
  }
  return `${fallback} (HTTP ${response.status}).`;
}

function localDateTimeToUtc(value: string, offsetMinutes: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day, hour, minute] = match;
  return new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
      + offsetMinutes * 60_000,
  ).toISOString();
}

export async function fetchCalendarEvents(start: string, end: string) {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado.", events: [] as CalendarEvent[] };
  try {
    const query = new URLSearchParams({ start, end });
    const response = await fetch(getApiUrl(`/api/calendar/events?${query}`), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return { error: await getError(response, "No se pudo cargar la agenda"), events: [] as CalendarEvent[] };
    const events: unknown = await response.json();
    if (!Array.isArray(events)) return { error: "El servidor devolvió eventos no válidos.", events: [] as CalendarEvent[] };
    return { events: events as CalendarEvent[] };
  } catch (error) {
    console.error("Error cargando eventos de agenda:", error);
    return { error: "Error de conexión al cargar la agenda.", events: [] as CalendarEvent[] };
  }
}

export async function fetchCalendarParticipants() {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado.", participants: [] as CalendarParticipant[] };
  try {
    const response = await fetch(getApiUrl("/api/calendar/participants"), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) {
      return { error: await getError(response, "No se pudieron cargar los participantes"), participants: [] as CalendarParticipant[] };
    }
    const participants: unknown = await response.json();
    if (!Array.isArray(participants)) {
      return { error: "El servidor devolvió participantes no válidos.", participants: [] as CalendarParticipant[] };
    }
    return { participants: participants as CalendarParticipant[] };
  } catch (error) {
    console.error("Error cargando participantes de agenda:", error);
    return { error: "Error de conexión al cargar los participantes.", participants: [] as CalendarParticipant[] };
  }
}

export async function createCalendarMeetingAction(
  previousState: CalendarActionState | null,
  formData: FormData,
): Promise<CalendarActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  const title = String(formData.get("title") || "").trim();
  const startsAt = String(formData.get("starts_at") || "");
  const endsAt = String(formData.get("ends_at") || "");
  const timezoneOffset = Number(formData.get("timezone_offset_minutes") || 0);
  const attendeeIds = formData.getAll("attendee_ids").map(String).filter(Boolean);
  if (!title || !startsAt || !endsAt) {
    return { error: "Completa el título, la fecha y las horas de inicio y fin." };
  }
  try {
    const response = await fetch(getApiUrl("/api/calendar/meetings"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title,
        description: String(formData.get("description") || "").trim() || null,
        starts_at: localDateTimeToUtc(startsAt, timezoneOffset),
        ends_at: localDateTimeToUtc(endsAt, timezoneOffset),
        attendee_ids: attendeeIds,
      }),
    });
    if (!response.ok) return { error: await getError(response, "No se pudo crear la reunión") };
    revalidatePath("/dashboard/agenda");
    return { success: true };
  } catch (error) {
    console.error("Error creando reunión:", error);
    return { error: "Error de conexión al crear la reunión." };
  }
}

export async function cancelCalendarMeetingAction(meetingId: string): Promise<CalendarActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  try {
    const response = await fetch(getApiUrl(`/api/calendar/meetings/${encodeURIComponent(meetingId)}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: "cancelled" }),
    });
    if (!response.ok) return { error: await getError(response, "No se pudo cancelar la reunión") };
    revalidatePath("/dashboard/agenda");
    return { success: true };
  } catch (error) {
    console.error("Error cancelando reunión:", error);
    return { error: "Error de conexión al cancelar la reunión." };
  }
}
