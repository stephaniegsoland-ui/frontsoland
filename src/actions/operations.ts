"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getApiUrl } from "@/lib/backend-url";

export interface OperationsActionState {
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

export async function fetchOperationalTasks() {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado.", tasks: [] };
  try {
    const response = await fetch(getApiUrl("/api/tasks"), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return { error: await getError(response, "No se pudieron cargar las tareas"), tasks: [] };
    const tasks: unknown = await response.json();
    if (!Array.isArray(tasks)) return { error: "El servidor devolvió una lista de tareas no válida.", tasks: [] };
    return { tasks };
  } catch (error) {
    console.error("Error cargando tareas operativas:", error);
    return { error: "Error de conexión al cargar tareas.", tasks: [] };
  }
}

export async function createOperationalTaskAction(
  previousState: OperationsActionState | null,
  formData: FormData,
): Promise<OperationsActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  const dueAt = String(formData.get("due_at") || "");
  const offsetMinutes = Number(formData.get("timezone_offset_minutes") || 0);
  const assigneeId = String(formData.get("assignee_id") || "");
  const payload = {
    title: String(formData.get("title") || "").trim(),
    description: String(formData.get("description") || "").trim() || null,
    priority: String(formData.get("priority") || "normal"),
    assignee_id: assigneeId || null,
    due_at: dueAt ? localDateTimeToUtc(dueAt, offsetMinutes) : null,
    related_module: String(formData.get("related_module") || "").trim() || null,
    related_id: String(formData.get("related_id") || "").trim() || null,
  };
  if (!payload.title) return { error: "El título de la tarea es obligatorio." };
  try {
    const response = await fetch(getApiUrl("/api/tasks"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { error: await getError(response, "No se pudo crear la tarea") };
    revalidatePath("/dashboard/tareas");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Error creando tarea operativa:", error);
    return { error: "Error de conexión al crear la tarea." };
  }
}

export async function updateOperationalTaskStatusAction(
  taskId: string,
  status: "open" | "in_progress" | "completed" | "cancelled",
): Promise<OperationsActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  try {
    const response = await fetch(getApiUrl(`/api/tasks/${taskId}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) return { error: await getError(response, "No se pudo actualizar la tarea") };
    revalidatePath("/dashboard/tareas");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Error actualizando tarea operativa:", error);
    return { error: "Error de conexión al actualizar la tarea." };
  }
}

export async function bulkUpdateOperationalTaskStatusAction(
  taskIds: string[],
  status: "in_progress" | "completed" | "cancelled",
): Promise<OperationsActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  if (taskIds.length < 1 || taskIds.length > 100) {
    return { error: "Selecciona entre 1 y 100 tareas." };
  }
  try {
    const response = await fetch(getApiUrl("/api/tasks/bulk-status"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ task_ids: taskIds, status }),
    });
    if (!response.ok) return { error: await getError(response, "No se pudieron actualizar las tareas") };
    revalidatePath("/dashboard/tareas");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Error actualizando tareas en bloque:", error);
    return { error: "Error de conexión al actualizar las tareas." };
  }
}

export async function fetchSupplierWorkflowData() {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado.", companies: [], quotes: [], orders: [] };
  try {
    const [companiesResponse, workflowResponse] = await Promise.all([
      fetch(getApiUrl("/api/admin/companies/"), {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
      fetch(getApiUrl("/api/operations/supplier-workflow"), {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
    ]);
    if (!companiesResponse.ok) return { error: await getError(companiesResponse, "No se pudieron cargar las empresas"), companies: [], quotes: [], orders: [] };
    if (!workflowResponse.ok) return { error: await getError(workflowResponse, "No se pudieron cargar las cotizaciones"), companies: [], quotes: [], orders: [] };
    const [companies, workflow] = await Promise.all([
      companiesResponse.json() as Promise<unknown>,
      workflowResponse.json() as Promise<unknown>,
    ]);
    if (!Array.isArray(companies) || !workflow || typeof workflow !== "object") {
      return { error: "El servidor devolvió datos de proveedores no válidos.", companies: [], quotes: [], orders: [] };
    }
    const quotes = "quotes" in workflow && Array.isArray(workflow.quotes) ? workflow.quotes : [];
    const orders = "orders" in workflow && Array.isArray(workflow.orders) ? workflow.orders : [];
    return { companies, quotes, orders };
  } catch (error) {
    console.error("Error cargando cotizaciones de proveedores:", error);
    return { error: "Error de conexión al cargar proveedores.", companies: [], quotes: [], orders: [] };
  }
}

export async function createSupplierQuoteAction(
  procuraId: string,
  previousState: OperationsActionState | null,
  formData: FormData,
): Promise<OperationsActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  const supplierCompanyId = String(formData.get("supplier_company_id") || "");
  const amountValue = String(formData.get("amount") || "").trim();
  const amount = Number(amountValue);
  const deliveryDaysValue = String(formData.get("delivery_days") || "");
  const payload = {
    supplier_company_id: supplierCompanyId,
    reference: String(formData.get("reference") || "").trim() || null,
    amount,
    currency: String(formData.get("currency") || "USD"),
    delivery_days: deliveryDaysValue ? Number(deliveryDaysValue) : null,
    valid_until: String(formData.get("valid_until") || "") || null,
    notes: String(formData.get("notes") || "").trim() || null,
  };
  if (
    !supplierCompanyId
    || !amountValue
    || !Number.isFinite(amount)
    || amount < 0
    || (deliveryDaysValue && (!Number.isInteger(Number(deliveryDaysValue)) || Number(deliveryDaysValue) < 0))
  ) {
    return { error: "Selecciona un proveedor e indica un monto válido." };
  }
  try {
    const response = await fetch(getApiUrl(`/api/procura/${procuraId}/quotes`), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { error: await getError(response, "No se pudo registrar la cotización") };
    revalidatePath("/dashboard/procura");
    return { success: true };
  } catch (error) {
    console.error("Error registrando cotización:", error);
    return { error: "Error de conexión al registrar la cotización." };
  }
}

export async function createPurchaseOrderDraftAction(
  procuraId: string,
  previousState: OperationsActionState | null,
  formData: FormData,
): Promise<OperationsActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  const quoteId = String(formData.get("quote_id") || "");
  if (!quoteId) return { error: "Selecciona una cotización." };
  try {
    const response = await fetch(getApiUrl(`/api/procura/${procuraId}/purchase-orders`), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ quote_id: quoteId }),
    });
    if (!response.ok) return { error: await getError(response, "No se pudo crear el borrador") };
    revalidatePath("/dashboard/procura");
    return { success: true };
  } catch (error) {
    console.error("Error creando borrador de orden:", error);
    return { error: "Error de conexión al crear el borrador." };
  }
}

export async function approvePurchaseOrderAction(
  orderId: string,
): Promise<OperationsActionState> {
  const token = await getAccessToken();
  if (!token) return { error: "No autorizado." };
  try {
    const response = await fetch(getApiUrl(`/api/purchase-orders/${orderId}/approve`), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return { error: await getError(response, "No se pudo aprobar el borrador") };
    revalidatePath("/dashboard/procura");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Error aprobando borrador de orden:", error);
    return { error: "Error de conexión al aprobar el borrador." };
  }
}
