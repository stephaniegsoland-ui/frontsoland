"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Box, Button, Flex, Grid, Input, Text, VStack } from "@chakra-ui/react";
import {
  approvePurchaseOrderAction,
  createPurchaseOrderDraftAction,
  createSupplierQuoteAction,
  type OperationsActionState,
} from "@/actions/operations";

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

interface SupplierWorkflowPanelProps {
  procuraId: string;
  status: string;
  companies: SupplierCompany[];
  quotes: SupplierQuote[];
  orders: PurchaseOrder[];
  isAdmin: boolean;
  error?: string;
}

const initialState: OperationsActionState | null = null;

export function SupplierWorkflowPanel({
  procuraId,
  status,
  companies,
  quotes,
  orders,
  isAdmin,
  error,
}: SupplierWorkflowPanelProps) {
  const router = useRouter();
  const [isApproving, startApproval] = useTransition();
  const [approvalError, setApprovalError] = useState("");
  const [quoteState, quoteAction, quotePending] = useActionState(
    createSupplierQuoteAction.bind(null, procuraId),
    initialState,
  );
  const [orderState, orderAction, orderPending] = useActionState(
    createPurchaseOrderDraftAction.bind(null, procuraId),
    initialState,
  );
  const activeCompanies = companies.filter((company) =>
    ["activo", "active"].includes((company.status || "activo").toLowerCase()),
  );
  const activeOrder = orders.find((order) => order.status === "draft" || order.status === "approved");
  const eligible = status === "approved" || status === "in_progress";
  const quotesByCurrency = new Map<string, SupplierQuote[]>();
  for (const quote of quotes) {
    const currencyQuotes = quotesByCurrency.get(quote.currency) ?? [];
    currencyQuotes.push(quote);
    quotesByCurrency.set(quote.currency, currencyQuotes);
  }

  const approveOrder = (orderId: string) => {
    startApproval(async () => {
      const result = await approvePurchaseOrderAction(orderId);
      if (result.error) {
        setApprovalError(result.error);
        return;
      }
      setApprovalError("");
      router.refresh();
    });
  };

  if (!eligible) return null;

  return (
    <Box mt={4} p={4} bg="var(--soland-surface-121212)" borderRadius="xl" border="1px solid" borderColor="whiteAlpha.100">
      <Text fontWeight="bold" color="yellow.300" mb={3}>Cotizaciones y orden de compra</Text>
      {error && <Text color="red.300" fontSize="sm" mb={3}>{error}</Text>}
      {activeCompanies.length === 0 ? (
        <Text color="gray.400" fontSize="sm">No hay empresas activas para cotizar. Registra el proveedor en Empresas.</Text>
      ) : (
        <form action={quoteAction}>
          <Grid templateColumns={{ base: "1fr", md: "2fr 1fr 1fr 1fr" }} gap={2}>
            <select
              name="supplier_company_id"
              required
              defaultValue=""
              style={{ background: "var(--soland-surface-black)", color: "var(--soland-text-primary)", padding: "8px", borderRadius: "6px" }}
            >
              <option value="" disabled>Selecciona proveedor</option>
              {activeCompanies.map((company) => (
                <option key={company.id} value={company.id}>{company.name}</option>
              ))}
            </select>
            <Input name="amount" type="number" min="0" step="0.01" placeholder="Monto" required bg="var(--soland-surface-black)" />
            <select
              name="currency"
              defaultValue="USD"
              aria-label="Moneda"
              style={{ background: "var(--soland-surface-black)", color: "var(--soland-text-primary)", padding: "8px", borderRadius: "6px" }}
            >
              <option value="USD">USD</option>
              <option value="VES">VES</option>
              <option value="EUR">EUR</option>
            </select>
            <Input name="delivery_days" type="number" min="0" step="1" placeholder="Entrega (días)" bg="var(--soland-surface-black)" />
            <Input name="reference" placeholder="Referencia de cotización" bg="var(--soland-surface-black)" />
            <Input name="valid_until" type="date" aria-label="Válida hasta" bg="var(--soland-surface-black)" />
            <Input name="notes" placeholder="Condiciones / notas" bg="var(--soland-surface-black)" />
            <Button type="submit" size="sm" colorPalette="yellow" loading={quotePending}>Registrar cotización</Button>
          </Grid>
        </form>
      )}
      {quoteState?.error && <Text color="red.300" fontSize="sm" mt={2}>{quoteState.error}</Text>}
      {quoteState?.success && <Text color="green.300" fontSize="sm" mt={2}>Cotización registrada.</Text>}

      {quotes.length > 0 ? (
        <VStack align="stretch" gap={2} mt={4}>
          <Text color="gray.300" fontSize="sm" fontWeight="semibold">Comparación de cotizaciones (agrupadas por moneda)</Text>
          {[...quotesByCurrency.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([currency, currencyQuotes]) => (
            <VStack key={currency} align="stretch" gap={2}>
              <Text color="gray.400" fontSize="xs" fontWeight="bold">{currency}</Text>
              {currencyQuotes
                .slice()
                .sort((a, b) => a.amount - b.amount || (a.delivery_days ?? Number.MAX_SAFE_INTEGER) - (b.delivery_days ?? Number.MAX_SAFE_INTEGER))
                .map((quote) => (
                  <Flex key={quote.id} justify="space-between" gap={3} wrap="wrap" p={3} borderRadius="lg" bg="var(--soland-surface-black)">
                    <Text color="gray.200">{companies.find((company) => company.id === quote.supplier_company_id)?.name ?? "Proveedor"}</Text>
                    <Text color="yellow.200" fontWeight="bold">{quote.amount.toLocaleString("es-VE")} {quote.currency}</Text>
                    <Text color="gray.400" fontSize="sm">
                      {quote.delivery_days == null ? "Entrega sin indicar" : `${quote.delivery_days} días`}
                      {quote.valid_until ? ` · válida hasta ${new Date(`${quote.valid_until}T00:00:00`).toLocaleDateString("es-VE")}` : ""}
                    </Text>
                  </Flex>
                ))}
            </VStack>
          ))}
        </VStack>
      ) : (
        <Text color="gray.500" fontSize="sm" mt={3}>Todavía no hay cotizaciones registradas.</Text>
      )}

      {activeOrder ? (
        <Flex mt={4} align="center" justify="space-between" gap={3} wrap="wrap">
          <Text color={activeOrder.status === "draft" ? "orange.200" : "green.200"} fontSize="sm">
            Orden {activeOrder.status === "draft" ? "pendiente de aprobación" : "aprobada"}.
            {" "}No se envía al proveedor automáticamente.
          </Text>
          {isAdmin && activeOrder.status === "draft" && (
            <Button size="sm" colorPalette="green" loading={isApproving} onClick={() => approveOrder(activeOrder.id)}>
              Aprobar orden
            </Button>
          )}
        </Flex>
      ) : quotes.length > 0 ? (
        <form action={orderAction} style={{ marginTop: "1rem" }}>
          <Flex gap={2} wrap="wrap" align="center">
            <select
              name="quote_id"
              required
              defaultValue=""
              aria-label="Cotización para la orden"
              style={{ background: "var(--soland-surface-black)", color: "var(--soland-text-primary)", padding: "8px", borderRadius: "6px", minWidth: "220px" }}
            >
              <option value="" disabled>Selecciona la cotización elegida</option>
              {quotes.map((quote) => (
                <option key={quote.id} value={quote.id}>
                  {companies.find((company) => company.id === quote.supplier_company_id)?.name ?? "Proveedor"} — {quote.amount} {quote.currency}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" colorPalette="orange" loading={orderPending}>
              Crear borrador para administrador
            </Button>
          </Flex>
        </form>
      ) : null}
      {orderState?.error && <Text color="red.300" fontSize="sm" mt={2}>{orderState.error}</Text>}
      {orderState?.success && <Text color="green.300" fontSize="sm" mt={2}>Borrador enviado a aprobación administrativa.</Text>}
      {approvalError && <Text color="red.300" fontSize="sm" mt={2}>{approvalError}</Text>}
    </Box>
  );
}
