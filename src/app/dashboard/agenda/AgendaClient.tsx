"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import type { CSSProperties } from "react";
import NextLink from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  ExternalLink,
  Video,
  X,
} from "lucide-react";
import { Badge, Box, Button, Flex, Grid, Input, Text, Textarea, VStack } from "@chakra-ui/react";
import {
  cancelCalendarMeetingAction,
  createCalendarMeetingAction,
  fetchCalendarEvents,
  type CalendarActionState,
  type CalendarEvent,
  type CalendarParticipant,
} from "@/actions/calendar";

interface AgendaClientProps {
  initialEvents: CalendarEvent[];
  participants: CalendarParticipant[];
  initialMonth: string;
  error?: string;
}

const initialState: CalendarActionState | null = null;
const weekdayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const monthFormat = new Intl.DateTimeFormat("es-VE", { month: "long", year: "numeric" });
const eventColors: Record<CalendarEvent["event_type"], string> = {
  task: "#38bdf8",
  document: "#fb923c",
  procurement: "#c084fc",
  maintenance: "#f87171",
  meeting: "#34d399",
};
const eventNames: Record<CalendarEvent["event_type"], string> = {
  task: "Tarea",
  document: "Vencimiento",
  procurement: "Procura",
  maintenance: "Mantenimiento",
  meeting: "Videollamada",
};

function parseCalendarDate(value: string) {
  return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function eventDayKey(event: CalendarEvent) {
  return event.all_day ? event.starts_at.slice(0, 10) : dayKey(parseCalendarDate(event.starts_at));
}

function monthRange(date: Date) {
  return {
    start: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`,
    end: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()).padStart(2, "0")}`,
  };
}

function toLocalDateTimeValue(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

export function AgendaClient({ initialEvents, participants, initialMonth, error }: AgendaClientProps) {
  const [events, setEvents] = useState(initialEvents);
  const [month, setMonth] = useState(() => {
    const [year, value] = initialMonth.split("-").map(Number);
    return new Date(year, value - 1, 1);
  });
  const [selectedDay, setSelectedDay] = useState(dayKey(new Date()));
  const [showForm, setShowForm] = useState(false);
  const [actionError, setActionError] = useState("");
  const [isCancelling, startCancel] = useTransition();
  const [timezoneOffset] = useState(() => new Date().getTimezoneOffset());
  const [loading, setLoading] = useState(false);
  const [formState, formAction, isCreating] = useActionState(
    async (previousState: CalendarActionState | null, formData: FormData) => {
      const result = await createCalendarMeetingAction(previousState, formData);
      if (result.success) {
        setShowForm(false);
        const { start, end } = monthRange(month);
        const refreshed = await fetchCalendarEvents(start, end);
        setEvents(refreshed.events);
        setActionError(refreshed.error ?? "");
      }
      return result;
    },
    initialState,
  );
  const [visibleTypes, setVisibleTypes] = useState<CalendarEvent["event_type"][]>([
    "task", "document", "procurement", "maintenance", "meeting",
  ]);
  const now = new Date();
  const defaultStart = new Date(now.getTime() + 60 * 60 * 1000);
  const defaultEnd = new Date(defaultStart.getTime() + 30 * 60 * 1000);
  const [initialStart] = useState(() => toLocalDateTimeValue(defaultStart));
  const [initialEnd] = useState(() => toLocalDateTimeValue(defaultEnd));

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = first.getDay();
    const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    return Array.from({ length: 42 }, (_, index) =>
      new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index),
    );
  }, [month]);
  const filteredEvents = useMemo(
    () => events.filter((event) => visibleTypes.includes(event.event_type)),
    [events, visibleTypes],
  );
  const selectedEvents = filteredEvents.filter((event) => eventDayKey(event) === selectedDay);

  const changeMonth = (offset: number) => {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setMonth(nextMonth);
    setSelectedDay(dayKey(nextMonth));
    const { start, end } = monthRange(nextMonth);
    setLoading(true);
    void fetchCalendarEvents(start, end).then((result) => {
      setEvents(result.events);
      setActionError(result.error ?? "");
      setLoading(false);
    });
  };

  const showCurrentMonth = () => {
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    setMonth(currentMonth);
    setSelectedDay(dayKey(now));
    const { start, end } = monthRange(currentMonth);
    setLoading(true);
    void fetchCalendarEvents(start, end).then((result) => {
      setEvents(result.events);
      setActionError(result.error ?? "");
      setLoading(false);
    });
  };

  const toggleType = (type: CalendarEvent["event_type"]) => {
    setVisibleTypes((current) => current.includes(type)
      ? current.filter((value) => value !== type)
      : [...current, type]);
  };

  const handleCancel = (meetingId: string) => {
    startCancel(async () => {
      const result = await cancelCalendarMeetingAction(meetingId);
      if (result.error) {
        setActionError(result.error);
        return;
      }
      setEvents((current) => current.filter((event) => event.id !== `meeting:${meetingId}`));
    });
  };

  const joinMeeting = (url: string) => {
    const callWindow = window.open(url, "_blank");
    if (callWindow) {
      callWindow.opener = null;
    } else {
      setActionError("El navegador bloqueó la videollamada. Permite ventanas emergentes e inténtalo de nuevo.");
    }
  };

  const statusLabel = (event: CalendarEvent) =>
    event.status === "overdue" ? "Vencido" : event.status === "completed" ? "Completado" : event.status;

  return (
    <Box p={{ base: 4, md: 6 }} minH="100vh" bg="var(--soland-surface-08080a)" color="var(--soland-text-primary)">
      <Flex justify="space-between" align={{ base: "flex-start", md: "center" }} gap={3} mb={5} wrap="wrap">
        <Flex align="center" gap={3}>
          <CalendarDays color="#facc15" size={28} />
          <Box>
            <Text fontSize="2xl" fontWeight="bold">Agenda operativa</Text>
            <Text color="gray.400" fontSize="sm">Tareas, vencimientos, procura, mantenimiento y videollamadas.</Text>
          </Box>
        </Flex>
        <Button colorPalette="yellow" onClick={() => setShowForm((value) => !value)}>
          {showForm ? <X size={16} /> : <Video size={16} />}
          {showForm ? "Cerrar" : "Programar reunión"}
        </Button>
      </Flex>

      <Flex gap={2} align="flex-start" mb={4} p={3} bg="orange.950/50" border="1px solid" borderColor="orange.800" borderRadius="lg">
        <AlertTriangle size={17} color="#fdba74" />
        <Text color="orange.100" fontSize="sm">
          Las videollamadas usan Jitsi Meet, un servicio externo, y se abren en otra pestaña. Si aparece “WebRTC is not available”, usa Chrome, Edge o Firefox actualizado y permite cámara y micrófono. La cámara no se activa hasta entrar a la llamada.
        </Text>
      </Flex>

      {(error || actionError || formState?.error) && (
        <Flex gap={2} align="center" p={3} mb={4} borderRadius="lg" bg="red.950" color="red.200">
          <AlertTriangle size={18} />
          <Text fontSize="sm">{actionError || formState?.error || error}</Text>
        </Flex>
      )}
      {formState?.success && <Text role="status" color="green.300" mb={3}>Reunión creada y se notificó a los participantes.</Text>}

      {showForm && (
        <Box mb={5} p={5} bg="var(--soland-surface-18181b)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl">
          <Text fontSize="lg" fontWeight="bold" mb={4}>Programar videollamada</Text>
          <form action={formAction}>
            <input type="hidden" name="timezone_offset_minutes" value={timezoneOffset} />
            <Grid templateColumns={{ base: "1fr", md: "repeat(2, 1fr)" }} gap={3}>
              <Input name="title" placeholder="Tema de la reunión" required maxLength={180} bg="var(--soland-surface-black)" />
              <Input name="starts_at" type="datetime-local" required defaultValue={initialStart} bg="var(--soland-surface-black)" />
              <Input name="ends_at" type="datetime-local" required defaultValue={initialEnd} bg="var(--soland-surface-black)" />
              <Box gridColumn={{ md: "1 / -1" }}>
                <Textarea name="description" placeholder="Descripción y agenda" maxLength={4000} bg="var(--soland-surface-black)" />
              </Box>
              <Box gridColumn={{ md: "1 / -1" }}>
                <Text color="gray.400" fontSize="sm" mb={2}>Invitar participantes (opcional)</Text>
                <Grid templateColumns={{ base: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(3, 1fr)" }} gap={2} maxH="140px" overflowY="auto">
                  {participants.map((participant) => (
                    <label key={participant.id} style={checkLabelStyle}>
                      <input type="checkbox" name="attendee_ids" value={participant.id} style={{ accentColor: "#facc15" }} />
                      <span>{participant.name}</span>
                    </label>
                  ))}
                </Grid>
              </Box>
            </Grid>
            <Flex gap={2} mt={4}>
              <Button type="submit" colorPalette="yellow" loading={isCreating}>Crear reunión</Button>
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            </Flex>
          </form>
        </Box>
      )}

      <Flex align="center" justify="space-between" gap={3} mb={3} wrap="wrap">
        <Flex align="center" gap={2}>
          <Button size="sm" variant="outline" aria-label="Mes anterior" onClick={() => changeMonth(-1)}><ArrowLeft size={16} /></Button>
          <Text minW="190px" textAlign="center" fontSize="lg" fontWeight="bold" textTransform="capitalize">
            {monthFormat.format(month)}
          </Text>
          <Button size="sm" variant="outline" aria-label="Mes siguiente" onClick={() => changeMonth(1)}><ArrowRight size={16} /></Button>
          <Button size="sm" variant="ghost" color="yellow.300" onClick={showCurrentMonth}>
            Hoy
          </Button>
        </Flex>
        <Text color="gray.500" fontSize="xs">{loading ? "Actualizando…" : `${filteredEvents.length} eventos en el mes`}</Text>
      </Flex>

      <Flex gap={2} wrap="wrap" mb={3}>
        {(Object.keys(eventNames) as CalendarEvent["event_type"][]).map((type) => (
          <Button
            key={type}
            size="xs"
            variant={visibleTypes.includes(type) ? "subtle" : "outline"}
            color={visibleTypes.includes(type) ? eventColors[type] : "gray.500"}
            onClick={() => toggleType(type)}
          >
            <span style={{ color: eventColors[type] }}>●</span>{eventNames[type]}
          </Button>
        ))}
      </Flex>

      <Grid templateColumns={{ base: "1fr", xl: "minmax(0, 1.65fr) minmax(300px, 0.8fr)" }} gap={4} alignItems="start">
        <Box p={{ base: 2, md: 4 }} bg="var(--soland-surface-18181b)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl">
          <Grid templateColumns="repeat(7, minmax(0, 1fr))" gap={{ base: 1, md: 2 }}>
            {weekdayNames.map((day) => (
              <Text key={day} textAlign="center" color="gray.400" fontSize="xs" fontWeight="bold" py={2}>{day}</Text>
            ))}
            {calendarDays.map((day) => {
              const key = dayKey(day);
              const dayEvents = filteredEvents.filter((event) => eventDayKey(event) === key);
              const isSelected = key === selectedDay;
              const isCurrentMonth = day.getMonth() === month.getMonth();
              const isToday = key === dayKey(now);
              return (
                <Box
                  key={key}
                  as="button"
                  textAlign="left"
                  minH={{ base: "68px", md: "96px" }}
                  p={{ base: 1, md: 2 }}
                  border="1px solid"
                  borderColor={isSelected ? "yellow.400" : isToday ? "yellow.700" : "whiteAlpha.100"}
                  bg={isSelected ? "yellow.950/30" : "var(--soland-surface-black)"}
                  borderRadius="md"
                  opacity={isCurrentMonth ? 1 : 0.45}
                  onClick={() => setSelectedDay(key)}
                  aria-label={`${key}, ${dayEvents.length} eventos`}
                >
                  <Flex justify="space-between" align="center">
                    <Text fontSize="sm" fontWeight={isToday || isSelected ? "bold" : "normal"} color={isToday ? "yellow.300" : "gray.200"}>
                      {day.getDate()}
                    </Text>
                    {dayEvents.length > 0 && <Badge size="sm" colorPalette="yellow">{dayEvents.length}</Badge>}
                  </Flex>
                  <VStack align="stretch" gap={1} mt={1} display={{ base: "none", md: "flex" }}>
                    {dayEvents.slice(0, 2).map((event) => (
                      <Text key={event.id} fontSize="10px" color={eventColors[event.event_type]} lineClamp={1}>
                        {event.title}
                      </Text>
                    ))}
                    {dayEvents.length > 2 && <Text fontSize="10px" color="gray.500">+{dayEvents.length - 2} más</Text>}
                  </VStack>
                </Box>
              );
            })}
          </Grid>
        </Box>

        <Box p={4} bg="var(--soland-surface-18181b)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl">
          <Flex align="center" justify="space-between" gap={2} mb={3}>
            <Box>
              <Text fontSize="lg" fontWeight="bold">Eventos del día</Text>
              <Text color="gray.500" fontSize="xs">{new Date(`${selectedDay}T12:00:00`).toLocaleDateString("es-VE", { dateStyle: "full" })}</Text>
            </Box>
            <CalendarDays size={18} color="#facc15" />
          </Flex>
          <VStack align="stretch" gap={2}>
            {selectedEvents.length === 0 ? (
              <Text color="gray.500" fontSize="sm" py={5} textAlign="center">No hay eventos para esta fecha.</Text>
            ) : selectedEvents.map((event) => (
              <Box key={event.id} p={3} bg="var(--soland-surface-black)" borderRadius="lg" borderLeft="3px solid" borderLeftColor={eventColors[event.event_type]}>
                <Flex justify="space-between" gap={2} align="start">
                  <Box minW={0}>
                    <Badge colorPalette="gray" mb={1}>{eventNames[event.event_type]}</Badge>
                    <Text color="gray.100" fontWeight="semibold" fontSize="sm">{event.title}</Text>
                    {event.description && <Text color="gray.400" fontSize="xs" mt={1}>{event.description}</Text>}
                    <Flex align="center" gap={1} color="gray.500" mt={2}>
                      <Clock3 size={12} />
                      {event.all_day ? (
                        <Text fontSize="xs">Todo el día</Text>
                      ) : (
                        <>
                          <Text fontSize="xs">{parseCalendarDate(event.starts_at).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" })}</Text>
                          {event.ends_at && <Text fontSize="xs">– {parseCalendarDate(event.ends_at).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" })}</Text>}
                        </>
                      )}
                    </Flex>
                    <Text fontSize="xs" color={event.status === "overdue" ? "red.300" : "gray.500"} mt={1}>{statusLabel(event)}</Text>
                  </Box>
                  {event.event_type === "meeting" && event.video_url ? (
                    <Button
                      size="xs"
                      colorPalette="green"
                      onClick={() => {
                        if (event.video_url) joinMeeting(event.video_url);
                      }}
                    >
                      <Video size={13} /> Unirse
                    </Button>
                  ) : (
                    <NextLink href={event.source_url}>
                      <Button size="xs" variant="outline" aria-label="Abrir módulo">
                        <ExternalLink size={13} />
                      </Button>
                    </NextLink>
                  )}
                </Flex>
                {event.event_type === "meeting" && event.id.startsWith("meeting:") && (
                  <Button
                    size="xs"
                    variant="ghost"
                    color="red.300"
                    mt={2}
                    onClick={() => handleCancel(event.id.slice("meeting:".length))}
                    loading={isCancelling}
                  >
                    Cancelar reunión
                  </Button>
                )}
              </Box>
            ))}
          </VStack>
        </Box>
      </Grid>

    </Box>
  );
}

const checkLabelStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: 8,
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 6,
  color: "#e2e8f0",
  fontSize: 13,
};
