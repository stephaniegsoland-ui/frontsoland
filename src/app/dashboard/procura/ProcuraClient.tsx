"use client";

import React from "react";
import { useActionState } from "react";
import type { UserRead } from "@/actions/auth";
import {
  Box,
  Button,
  Flex,
  Grid,
  Input,
  Text,
  VStack,
  Badge,
} from "@chakra-ui/react";
import { createProcuraAction, updateProcuraStatusAction } from "@/actions/procura";
import { ProcuraStats } from "./ProcuraStats";
import { SupplierWorkflowPanel } from "./SupplierWorkflowPanel";

interface ProcuraItem {
  id: string;
  requester_id?: string;
  requester_name?: string;
  usage?: string;
  notes?: string;
  requested_at?: string;
  status?: string;
  items?: Array<{
    name?: string;
    quantity?: number;
  }>;
}

interface StockItem {
  id: string;
  name: string;
  quantity: number;
}

interface SupplierCompany {
  id: string;
  name: string;
  status?: string;
}

interface SupplierQuote {
  id: string;
  procura_id: string;
  supplier_company_id: string;
  reference?: string | null;
  amount: number;
  currency: string;
  delivery_days?: number | null;
  valid_until?: string | null;
  notes?: string | null;
}

interface PurchaseOrder {
  id: string;
  procura_id: string;
  quote_id: string;
  status: "draft" | "approved" | "cancelled";
}

interface ProcuraClientProps {
  procuras?: ProcuraItem[];
  stockItems?: StockItem[];
  error?: string;
  currentUser?: UserRead | null;
  supplierCompanies?: SupplierCompany[];
  supplierQuotes?: SupplierQuote[];
  purchaseOrders?: PurchaseOrder[];
  supplierError?: string;
}

type Notification = {
  type: "success" | "error";
  message: string;
};

export function ProcuraClient({
  procuras = [],
  stockItems = [],
  error,
  currentUser,
  supplierCompanies = [],
  supplierQuotes = [],
  purchaseOrders = [],
  supplierError,
}: ProcuraClientProps) {
  const [notification, setNotification] = React.useState<Notification | null>(null);
  const [form, setForm] = React.useState({ usage: "", notes: "" });
  const [items, setItems] = React.useState<{ name: string; qty: number }[]>([{ name: "", qty: 1 }]);
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(0);
  const pageSize = 8;
  const [createState, createAction, createPending] = useActionState(
    async (previousState: Awaited<ReturnType<typeof createProcuraAction>> | null, formData: FormData) => {
      const result = await createProcuraAction(previousState, formData);
      if (result?.success) {
        setNotification({ type: "success", message: "Solicitud creada con éxito." });
        setForm({ usage: "", notes: "" });
        setItems([{ name: "", qty: 1 }]);
      } else if (result?.error) {
        setNotification({ type: "error", message: result.error });
      }
      return result;
    },
    null,
  );
  const [statusState, statusAction, statusPending] = useActionState(
    async (previousState: Awaited<ReturnType<typeof updateProcuraStatusAction>> | null, formData: FormData) => {
      const result = await updateProcuraStatusAction(previousState, formData);
      setNotification(
        result?.success
          ? { type: "success", message: "Estado de la solicitud actualizado." }
          : result?.error
            ? { type: "error", message: result.error }
            : null,
      );
      return result;
    },
    null,
  );

  function updateForm<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function addItemRow() {
    setItems((prev) => [...prev, { name: "", qty: 1 }]);
  }

  function updateItem(index: number, field: "name" | "qty", value: string | number) {
    setItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, [field]: field === "qty" ? Number(value) : String(value) } : item,
      ),
    );
  }

  function removeItemRow(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function normalizeStatus(status: string | undefined) {
    const value = (status || "").toLowerCase();
    if (value === "pending_admin") return "pending_admin";
    if (/pending|pendiente/.test(value)) return "pending_supervisor";
    if (/approved|aprobado/.test(value)) return "approved";
    if (/progress|progreso/.test(value)) return "in_progress";
    if (/completed|terminado|done/.test(value)) return "completed";
    return value || "pending_supervisor";
  }

  function getStatusLabel(status: string | undefined) {
    switch (normalizeStatus(status)) {
      case "pending_supervisor":
        return "Pendiente de supervisor";
      case "pending_admin":
        return "Pendiente de administrador";
      case "in_progress":
        return "En progreso";
      case "completed":
        return "Finalizado";
      case "approved":
        return "Aprobado";
      case "rejected":
        return "Rechazado";
      default:
        return status || "Pendiente";
    }
  }

  function getBadgeColor(status: string | undefined) {
    switch (normalizeStatus(status)) {
      case "pending_supervisor":
      case "pending_admin":
        return "yellow";
      case "in_progress":
        return "blue";
      case "completed":
      case "approved":
        return "green";
      case "rejected":
        return "red";
      default:
        return "gray";
    }
  }

  function getAvailableTransitions(status: string | undefined) {
    const normalized = normalizeStatus(status);
    const isAdmin = Boolean(currentUser?.is_superuser || currentUser?.level === 1);
    const isSupervisor = Boolean(currentUser?.level === 2 && !currentUser.is_superuser);
    if (isSupervisor && normalized === "pending_supervisor") return ["pending_admin", "rejected"];
    if (isAdmin && normalized === "pending_admin") return ["approved", "rejected"];
    if (isAdmin && normalized === "approved") return ["in_progress", "rejected"];
    if (isAdmin && normalized === "in_progress") return ["completed", "rejected"];
    if (isAdmin && normalized === "pending_supervisor") return ["rejected"];
    return [];
  }

  function validateBeforeSubmit() {
    if (!form.usage.trim()) return "Ingrese el uso del material solicitado.";
    const validItems = items.filter((item) => item.name.trim() && item.qty > 0);
    if (validItems.length === 0) return "Agrega al menos un material con cantidad válida.";
    return null;
  }

  const filteredProcuras = procuras.filter((procura) => {
    if (!query.trim()) return true;
    const lowerQuery = query.toLowerCase();
    return (
      (procura.usage || "").toLowerCase().includes(lowerQuery) ||
      (procura.requester_name || "").toLowerCase().includes(lowerQuery) ||
      (procura.status || "").toLowerCase().includes(lowerQuery) ||
      (procura.items || []).some((item) => (item.name || "").toLowerCase().includes(lowerQuery))
    );
  });

  const pagedProcuras = filteredProcuras.slice(page * pageSize, (page + 1) * pageSize);
  const totalMaterials = procuras.reduce(
    (sum, procura) => sum + (procura.items?.reduce((itemSum, item) => itemSum + (item.quantity || 0), 0) ?? 0),
    0,
  );

  return (
    <Box p={6} bg="var(--soland-surface-08080a)" minH="100vh" color="var(--soland-text-primary)">
      <Box maxW="7xl" mx="auto">
        <ProcuraStats procuras={procuras} />
        <Flex direction={{ base: "column", lg: "row" }} gap={6} mt={6}>
          <Box flex="1" bg="var(--soland-surface-18181b)" p={6} borderRadius="3xl" border="1px solid" borderColor="yellow.600">
            <Text fontSize="2xl" fontWeight="bold" color="var(--soland-accent-text)" mb={2}>
              Nueva solicitud de material
            </Text>
            <Text color="gray.400" mb={6}>
              Registra tu pedido con material, cantidad y uso. Solo verás tus propias solicitudes.
            </Text>

            <Box>
              <form
                action={createAction}
                onSubmit={(event) => {
                  const errorMessage = validateBeforeSubmit();
                  if (errorMessage) {
                    event.preventDefault();
                    setNotification({ type: "error", message: errorMessage });
                  }
                }}
              >
                <Grid templateColumns={{ base: "1fr" }} gap={4}>
                  <Input
                    name="usage"
                    placeholder="Uso / proyecto"
                    bg="var(--soland-surface-black)"
                    value={form.usage}
                    onChange={(event) => updateForm("usage", event.target.value)}
                  />
                  <Input
                    name="notes"
                    placeholder="Notas (opcional)"
                    bg="var(--soland-surface-black)"
                    value={form.notes}
                    onChange={(event) => updateForm("notes", event.target.value)}
                  />
                </Grid>

                <Box mt={6}>
                  <Text color="gray.300" mb={3} fontWeight="semibold">
                    Materiales solicitados
                  </Text>
                  <VStack align="stretch" gap={3}>
                    {items.map((item, index) => (
                      <Flex key={index} gap={2} align="flex-start" wrap="wrap">
                        <Input
                          name="item_name"
                          placeholder="Material"
                          bg="var(--soland-surface-black)"
                          value={item.name}
                          onChange={(event) => updateItem(index, "name", event.target.value)}
                          list={`stock-items-${index}`}
                        />
                        <Input
                          name="item_qty"
                          type="number"
                          placeholder="Cantidad"
                          bg="var(--soland-surface-black)"
                          value={item.qty}
                          min={1}
                          max={9999}
                          onChange={(event) => updateItem(index, "qty", Number(event.target.value))}
                          w={{ base: "100%", sm: "120px" }}
                        />
                        <Button type="button" size="sm" colorScheme="red" onClick={() => removeItemRow(index)}>
                          Eliminar
                        </Button>
                        <datalist id={`stock-items-${index}`}>
                          {stockItems.map((stockItem) => (
                            <option key={stockItem.id} value={stockItem.name} />
                          ))}
                        </datalist>
                      </Flex>
                    ))}
                  </VStack>
                  <Button type="button" mt={3} size="sm" variant="outline" onClick={addItemRow}>
                    + Agregar material
                  </Button>
                </Box>

                {(notification || error || createState?.success || statusState?.success) && (
                  <Box
                    mt={5}
                    p={4}
                    borderRadius="xl"
                    bg={notification?.type === "success" || createState?.success || statusState?.success ? "green.900/20" : "red.900/20"}
                    border="1px solid"
                    borderColor={notification?.type === "success" || createState?.success || statusState?.success ? "green.500/30" : "red.500/30"}
                  >
                    <Text color={notification?.type === "success" || createState?.success || statusState?.success ? "green.300" : "red.300"}>
                      {notification?.message || createState?.error || statusState?.error || error || "Solicitud creada con éxito."}
                    </Text>
                  </Box>
                )}

                <Button mt={6} type="submit" w="full" bg="yellow.400" color="black" _hover={{ bg: "yellow.500" }} py={5} loading={createPending}>
                  Crear solicitud de material
                </Button>
              </form>
            </Box>
          </Box>

          <Box flex="1.2" bg="var(--soland-surface-18181b)" p={6} borderRadius="3xl" border="1px solid" borderColor="whiteAlpha.100">
            <Text fontSize="2xl" fontWeight="bold" mb={2}>
              Tus solicitudes
            </Text>
            <Text color="gray.400" mb={4}>
              Este listado contiene solo tus solicitudes de material.
            </Text>

            <Input
              placeholder="Buscar por uso, estado o material"
              bg="var(--soland-surface-10101a)"
              borderColor="#2d2d2d"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
            />

            <Box mt={6} bg="var(--soland-surface-0b0b0c)" p={4} borderRadius="2xl" border="1px solid" borderColor="whiteAlpha.100">
              <Text color="gray.400" fontSize="sm" mb={3}>
                Resumen
              </Text>
              <Flex gap={3} wrap="wrap">
                <Box flex="1" minW="120px" p={3} bg="var(--soland-surface-121212)" borderRadius="2xl">
                  <Text color="gray.400" fontSize="xs">
                    Solicitudes
                  </Text>
                  <Text color="var(--soland-text-primary)" fontSize="2xl" fontWeight="bold">
                    {procuras.length}
                  </Text>
                </Box>
                <Box flex="1" minW="120px" p={3} bg="var(--soland-surface-121212)" borderRadius="2xl">
                  <Text color="gray.400" fontSize="xs">
                    Materiales totales
                  </Text>
                  <Text color="var(--soland-text-primary)" fontSize="2xl" fontWeight="bold">
                    {totalMaterials}
                  </Text>
                </Box>
              </Flex>
            </Box>

            <Box mt={5} bg="var(--soland-surface-0b0b0c)" p={4} borderRadius="2xl" border="1px solid" borderColor="whiteAlpha.100">
              <VStack align="stretch" gap={3}>
                {pagedProcuras.length > 0 ? (
                  pagedProcuras.map((procura) => (
                    <Box key={procura.id} borderTop="1px solid rgba(255,255,255,0.08)" pt={3}>
                      <Text fontWeight="semibold">Solicitud {procura.id}</Text>
                      <Text color="gray.400" fontSize="xs">
                        {procura.requester_name || currentUser?.username || "Tú"}
                      </Text>
                      <VStack align="flex-start" gap={1} mt={2}>
                        {(procura.items || []).length > 0 ? (
                          procura.items!.map((item, index) => (
                            <Text key={index} color="var(--soland-text-primary)">
                              {item.name || "Material"} - {item.quantity ?? 0}
                            </Text>
                          ))
                        ) : (
                          <Text color="gray.500">Sin materiales</Text>
                        )}
                      </VStack>
                      <Flex justify="space-between" align="center" mt={2} wrap="wrap" gap={2}>
                        <Text color="gray.400">Uso: {procura.usage || "-"}</Text>
                      <Badge colorScheme={getBadgeColor(procura.status)} variant="subtle" py={2} px={3} borderRadius="full">
                        {getStatusLabel(procura.status)}
                      </Badge>
                      {procura.notes ? (
                        <Text color="gray.400" fontSize="sm">Notas: {procura.notes}</Text>
                      ) : null}
                      {getAvailableTransitions(procura.status).length > 0 ? (
                        <Box mt={3} p={3} bg="var(--soland-surface-121212)" borderRadius="2xl">
                          <Text color="gray.300" fontSize="sm" mb={2}>Siguiente paso de aprobación</Text>
                          <form action={statusAction}>
                            <input type="hidden" name="request_id" value={procura.id} />
                            <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap={3}>
                              <select
                                name="status"
                                required
                                defaultValue=""
                                style={{ background: "var(--soland-surface-black)", color: "var(--soland-text-primary)", padding: "8px", borderRadius: "6px" }}
                              >
                                <option value="" disabled>Selecciona una acción</option>
                                {getAvailableTransitions(procura.status).map((nextStatus) => (
                                  <option key={nextStatus} value={nextStatus}>
                                    {getStatusLabel(nextStatus)}
                                  </option>
                                ))}
                              </select>
                              <Input
                                name="notes"
                                placeholder="Notas (opcional)"
                                bg="var(--soland-surface-black)"
                              />
                            </Grid>
                            <Button mt={3} size="sm" type="submit" loading={statusPending}>
                              Confirmar decisión
                            </Button>
                          </form>
                        </Box>
                      ) : null}
                      </Flex>
                      {currentUser && (currentUser.is_superuser || currentUser.level <= 2) && (
                        <SupplierWorkflowPanel
                          procuraId={procura.id}
                          status={normalizeStatus(procura.status)}
                          companies={supplierCompanies}
                          quotes={supplierQuotes.filter((quote) => quote.procura_id === procura.id)}
                          orders={purchaseOrders.filter((order) => order.procura_id === procura.id)}
                          isAdmin={Boolean(currentUser.is_superuser || currentUser.level === 1)}
                          error={supplierError}
                        />
                      )}
                      <Text color="gray.400" fontSize="sm" mt={1}>
                        {procura.requested_at ? new Date(procura.requested_at).toLocaleDateString("es-PE") : "-"}
                      </Text>
                    </Box>
                  ))
                ) : (
                  <Text color="gray.500" py={4} textAlign="center">
                    {currentUser ? "No hay solicitudes de material para este usuario." : "Inicia sesión para ver tus solicitudes."}
                  </Text>
                )}
              </VStack>
            </Box>

            <Flex gap={2} mt={5} justify="flex-end" align="center" flexWrap="wrap">
              <Button size="sm" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0}>
                Anterior
              </Button>
              <Button size="sm" onClick={() => setPage((current) => current + 1)} disabled={(page + 1) * pageSize >= filteredProcuras.length}>
                Siguiente
              </Button>
              <Text color="gray.400">{filteredProcuras.length} resultados</Text>
            </Flex>
          </Box>
        </Flex>
      </Box>
    </Box>
  );
}
