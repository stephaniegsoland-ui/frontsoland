"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Input,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { AlertTriangle, CheckCircle2, ClipboardList, Clock3 } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  bulkUpdateOperationalTaskStatusAction,
  createOperationalTaskAction,
  updateOperationalTaskStatusAction,
  type OperationsActionState,
} from "@/actions/operations";

interface TaskRecord {
  id: string;
  title: string;
  description?: string | null;
  status: "open" | "in_progress" | "completed" | "cancelled";
  priority: "low" | "normal" | "high" | "urgent";
  created_by_id: string;
  assignee_id?: string | null;
  due_at?: string | null;
  created_at: string;
  completed_at?: string | null;
  escalated_at?: string | null;
}

interface UserOption {
  id: string;
  username: string;
  email: string;
}

interface TareasClientProps {
  tasks: TaskRecord[];
  users: UserOption[];
  currentUserId: string;
  canManage: boolean;
  currentTime: string;
  error?: string;
}

const initialState: OperationsActionState | null = null;
const statusNames: Record<TaskRecord["status"], string> = {
  open: "Abierta",
  in_progress: "En progreso",
  completed: "Completada",
  cancelled: "Cancelada",
};

function displayDate(value?: string | null) {
  if (!value) return "Sin vencimiento";
  const date = parseApiDate(value);
  return Number.isNaN(date.getTime()) ? "Fecha inválida" : date.toLocaleString("es-VE");
}

function parseApiDate(value: string) {
  return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
}

export function TareasClient({
  tasks,
  users,
  currentUserId,
  canManage,
  currentTime,
  error,
}: TareasClientProps) {
  const router = useRouter();
  const [formState, formAction, isCreating] = useActionState(createOperationalTaskAction, initialState);
  const [isUpdating, startUpdate] = useTransition();
  const [updateError, setUpdateError] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<"in_progress" | "completed" | "cancelled">("completed");
  const [isBulkUpdating, startBulkUpdate] = useTransition();
  const [timezoneOffset] = useState(() => new Date().getTimezoneOffset());
  const filteredTasks = useMemo(
    () => tasks.filter((task) => filter === "all" || task.status === filter),
    [tasks, filter],
  );
  const now = parseApiDate(currentTime).getTime();
  const openCount = tasks.filter((task) => task.status === "open" || task.status === "in_progress").length;
  const overdueCount = tasks.filter(
    (task) => ["open", "in_progress"].includes(task.status) && task.due_at && parseApiDate(task.due_at).getTime() < now,
  ).length;
  const escalatedCount = tasks.filter((task) => task.escalated_at && ["open", "in_progress"].includes(task.status)).length;

  const updateStatus = (taskId: string, status: TaskRecord["status"]) => {
    startUpdate(async () => {
      const result = await updateOperationalTaskStatusAction(taskId, status);
      if (result.error) {
        setUpdateError(result.error);
        return;
      }
      setUpdateError("");
      router.refresh();
    });
  };

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((current) => current.includes(taskId)
      ? current.filter((id) => id !== taskId)
      : [...current, taskId]);
  };

  const applyBulkStatus = () => {
    startBulkUpdate(async () => {
      const result = await bulkUpdateOperationalTaskStatusAction(selectedTaskIds, bulkStatus);
      if (result.error) {
        setUpdateError(result.error);
        return;
      }
      setUpdateError("");
      setSelectedTaskIds([]);
      router.refresh();
    });
  };

  const assigneeName = (assigneeId?: string | null) =>
    users.find((user) => user.id === assigneeId)?.username ?? (assigneeId ? "Usuario asignado" : "Sin asignar");

  return (
    <Box p={{ base: 4, md: 6 }} minH="100vh" bg="var(--soland-surface-08080a)" color="var(--soland-text-primary)">
      <Flex align="center" gap={3} mb={6}>
        <ClipboardList color="#facc15" size={28} />
        <Box>
          <Text fontSize="2xl" fontWeight="bold">Cola de tareas</Text>
          <Text color="gray.400" fontSize="sm">Responsables, plazos y seguimiento de tareas operativas.</Text>
        </Box>
      </Flex>

      {(error || formState?.error || updateError) && (
        <Flex gap={2} align="center" p={3} mb={4} borderRadius="lg" bg="red.950" color="red.200">
          <AlertTriangle size={18} />
          <Text fontSize="sm">{error || formState?.error || updateError}</Text>
        </Flex>
      )}

      <Grid templateColumns={{ base: "1fr", md: "repeat(3, 1fr)" }} gap={3} mb={5}>
        <Kpi label="Tareas abiertas" value={openCount} icon={<ClipboardList size={18} />} />
        <Kpi label="Vencidas" value={overdueCount} icon={<Clock3 size={18} />} />
        <Kpi label="Escaladas" value={escalatedCount} icon={<AlertTriangle size={18} />} />
      </Grid>

      <Grid templateColumns={{ base: "1fr", xl: canManage ? "minmax(300px, 0.8fr) minmax(0, 1.5fr)" : "1fr" }} gap={5}>
        <Box p={5} bg="var(--soland-surface-18181b)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl" h="fit-content">
          <Text fontSize="lg" fontWeight="bold" mb={4}>{canManage ? "Crear y asignar tarea" : "Crear tarea personal"}</Text>
          <form action={formAction}>
            <VStack align="stretch" gap={3}>
              <Input name="title" placeholder="Título de la tarea" required maxLength={180} bg="var(--soland-surface-black)" />
              <Textarea name="description" placeholder="Descripción y resultado esperado" maxLength={4000} bg="var(--soland-surface-black)" />
              <label style={{ color: "#a0aec0", fontSize: 13 }}>
                Fecha límite
                <Input mt={1} name="due_at" type="datetime-local" bg="var(--soland-surface-black)" />
              </label>
              <input type="hidden" name="timezone_offset_minutes" value={timezoneOffset} />
              <select name="priority" defaultValue="normal" aria-label="Prioridad" style={selectStyle}>
                <option value="low">Baja</option>
                <option value="normal">Normal</option>
                <option value="high">Alta</option>
                <option value="urgent">Urgente</option>
              </select>
              {canManage && (
                <select name="assignee_id" defaultValue="" required aria-label="Responsable" style={selectStyle}>
                  <option value="" disabled>Selecciona un responsable</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>{user.username} — {user.email}</option>
                  ))}
                </select>
              )}
              <Button type="submit" colorPalette="yellow" loading={isCreating}>Crear tarea</Button>
              {formState?.success && <Text color="green.300" fontSize="sm">Tarea creada.</Text>}
            </VStack>
          </form>
        </Box>

        <Box p={5} bg="var(--soland-surface-18181b)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl">
          <Flex justify="space-between" align="center" gap={3} mb={4} wrap="wrap">
            <Text fontSize="lg" fontWeight="bold">Tareas</Text>
            <Flex gap={2} align="center" wrap="wrap">
              {canManage && selectedTaskIds.length > 0 && (
                <>
                  <Text color="gray.400" fontSize="xs">{selectedTaskIds.length} seleccionadas</Text>
                  <select value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value as typeof bulkStatus)} aria-label="Estado para acciones masivas" style={selectStyle}>
                    <option value="in_progress">En progreso</option>
                    <option value="completed">Completar</option>
                    <option value="cancelled">Cancelar</option>
                  </select>
                  <Button size="sm" colorPalette="yellow" onClick={applyBulkStatus} loading={isBulkUpdating}>
                    Aplicar
                  </Button>
                </>
              )}
              <select value={filter} onChange={(event) => { setFilter(event.target.value); setSelectedTaskIds([]); }} aria-label="Filtrar tareas" style={selectStyle}>
                <option value="all">Todos los estados</option>
                <option value="open">Abiertas</option>
                <option value="in_progress">En progreso</option>
                <option value="completed">Completadas</option>
                <option value="cancelled">Canceladas</option>
              </select>
            </Flex>
          </Flex>
          <VStack align="stretch" gap={3}>
            {filteredTasks.length === 0 ? (
              <Text color="gray.500" textAlign="center" py={8}>No hay tareas para mostrar.</Text>
            ) : filteredTasks.map((task) => {
              const isOverdue = ["open", "in_progress"].includes(task.status)
                && task.due_at
                && parseApiDate(task.due_at).getTime() < now;
              const canUpdate = canManage || task.assignee_id === currentUserId;
              return (
                <Box key={task.id} p={4} bg="var(--soland-surface-black)" borderRadius="lg" border="1px solid" borderColor={isOverdue ? "orange.700" : "whiteAlpha.100"}>
                  <Flex justify="space-between" gap={3} wrap="wrap" align="flex-start">
                    <Flex minW={0} flex="1" gap={3} align="flex-start">
                      {canManage && ["open", "in_progress"].includes(task.status) && (
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar tarea ${task.title}`}
                          checked={selectedTaskIds.includes(task.id)}
                          onChange={() => toggleTaskSelection(task.id)}
                          style={{ accentColor: "#facc15", marginTop: 6 }}
                        />
                      )}
                      <Box minW={0} flex="1">
                        <Flex align="center" gap={2} wrap="wrap">
                          <Text fontWeight="bold">{task.title}</Text>
                          <Badge colorPalette={task.priority === "urgent" || task.priority === "high" ? "red" : "gray"}>{task.priority}</Badge>
                          <Badge colorPalette={task.status === "completed" ? "green" : task.status === "cancelled" ? "gray" : "blue"}>{statusNames[task.status]}</Badge>
                          {task.escalated_at && <Badge colorPalette="orange">Escalada</Badge>}
                        </Flex>
                        {task.description && <Text mt={2} color="gray.300" fontSize="sm">{task.description}</Text>}
                        <Text mt={2} color={isOverdue ? "orange.300" : "gray.500"} fontSize="xs">
                          Responsable: {assigneeName(task.assignee_id)} · Vence: {displayDate(task.due_at)}
                        </Text>
                      </Box>
                    </Flex>
                    {canUpdate && task.status !== "cancelled" && task.status !== "completed" && (
                      <Flex gap={2}>
                        {task.status === "open" && (
                          <Button size="xs" variant="outline" onClick={() => updateStatus(task.id, "in_progress")} loading={isUpdating}>
                            Iniciar
                          </Button>
                        )}
                        <Button size="xs" colorPalette="green" onClick={() => updateStatus(task.id, "completed")} loading={isUpdating}>
                          <CheckCircle2 size={14} /> Completar
                        </Button>
                      </Flex>
                    )}
                  </Flex>
                </Box>
              );
            })}
          </VStack>
        </Box>
      </Grid>
    </Box>
  );
}

function Kpi({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <Flex align="center" gap={3} p={4} bg="var(--soland-surface-18181b)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl">
      <Box color="yellow.300">{icon}</Box>
      <Box>
        <Text fontSize="xs" color="gray.400" textTransform="uppercase">{label}</Text>
        <Text fontSize="2xl" fontWeight="bold">{value}</Text>
      </Box>
    </Flex>
  );
}

const selectStyle: CSSProperties = {
  background: "var(--soland-surface-black)",
  color: "var(--soland-text-primary)",
  padding: "8px",
  borderRadius: "6px",
  border: "1px solid rgba(255,255,255,0.16)",
};
