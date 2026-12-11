import { getCurrentUser } from "@/actions/auth";
import { fetchCalendarEvents, fetchCalendarParticipants } from "@/actions/calendar";
import { redirect } from "next/navigation";
import { AgendaClient } from "./AgendaClient";

export const dynamic = "force-dynamic";

export default async function AgendaPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const start = monthStart.toISOString().slice(0, 10);
  const end = monthEnd.toISOString().slice(0, 10);
  const [eventResult, participantResult] = await Promise.all([
    fetchCalendarEvents(start, end),
    fetchCalendarParticipants(),
  ]);
  return (
    <AgendaClient
      initialEvents={eventResult.events}
      participants={participantResult.participants.filter((participant) => participant.id !== user.id)}
      initialMonth={`${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`}
      error={eventResult.error || participantResult.error}
    />
  );
}
