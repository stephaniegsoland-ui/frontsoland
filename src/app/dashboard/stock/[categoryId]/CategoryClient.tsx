"use client";

import { useState, useActionState } from "react";
import { 
  Box, 
  Flex, 
  Text, 
  Button, 
  Input, 
  VStack, 
  HStack, 
  Grid,
} from "@chakra-ui/react";
import { ArrowLeft, Search, Plus, Trash2, List } from "lucide-react";
import Link from "next/link";
import {
  createItemAction,
  importInventoryCsvAction,
  updateMinimumStockAction,
} from "@/actions/inventario";

// 1. Actualizamos la interfaz EXACTAMENTE como responde tu API
interface ItemRead {
  id: string | number; // Soporta UUIDs
  name: string;
  quantity: number;    // Cambio de 'cantidad' a 'quantity'
  minimum_quantity?: number;
  attribute: Record<string, unknown>; // Diccionario de atributos
  category_id: number;
}

interface CategoryClientProps {
  categoryId: number;
  categoryName: string;
  items: ItemRead[];
  canManageInventory: boolean;
}

interface CsvImportRow {
  name: string;
  quantity: number;
  minimum_quantity?: number;
  attribute: Record<string, unknown>;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("El CSV contiene comillas sin cerrar.");
  cells.push(cell.trim());
  return cells;
}

function csvEscape(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export function CategoryClient({ categoryId, categoryName, items, canManageInventory }: CategoryClientProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [state, formAction, isPending] = useActionState(createItemAction, null);
  const [attributes, setAttributes] = useState([{ key: "", value: "" }]);
  const [importRows, setImportRows] = useState<CsvImportRow[]>([]);
  const [importMessage, setImportMessage] = useState("");
  const [importing, setImporting] = useState(false);

  const previewCsv = async (file?: File) => {
    if (!file) return;
    try {
      const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
      if (lines.length < 2) throw new Error("El CSV debe incluir encabezado y al menos una fila.");
      const headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase());
      const nameIndex = headers.indexOf("name");
      const quantityIndex = headers.indexOf("quantity");
      const minimumIndex = headers.indexOf("minimum_quantity");
      const attributeIndex = headers.indexOf("attribute");
      if (nameIndex < 0 || quantityIndex < 0) {
        throw new Error("Encabezados requeridos: name,quantity. Opcionales: minimum_quantity,attribute.");
      }
      const rows = lines.slice(1).map((line, index) => {
        const cells = parseCsvLine(line);
        const name = cells[nameIndex]?.trim();
        const quantity = Number(cells[quantityIndex]);
        const minimum = minimumIndex < 0 || !cells[minimumIndex] ? undefined : Number(cells[minimumIndex]);
        if (!name || !Number.isInteger(quantity) || quantity < 0 || (minimum !== undefined && (!Number.isInteger(minimum) || minimum < 0))) {
          throw new Error(`Fila ${index + 2}: nombre y cantidades enteras no negativas son obligatorios.`);
        }
        let attribute: Record<string, unknown> = {};
        if (attributeIndex >= 0 && cells[attributeIndex]) {
          const parsed: unknown = JSON.parse(cells[attributeIndex]);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error(`Fila ${index + 2}: attribute debe ser un objeto JSON.`);
          }
          attribute = parsed as Record<string, unknown>;
        }
        return { name, quantity, minimum_quantity: minimum, attribute };
      });
      if (rows.length > 500) throw new Error("El máximo permitido es 500 filas por importación.");
      const uniqueNames = new Set(rows.map((row) => row.name.toLocaleLowerCase()));
      if (uniqueNames.size !== rows.length) throw new Error("El archivo contiene nombres duplicados.");
      setImportRows(rows);
      setImportMessage(`${rows.length} filas válidas. Las cantidades se actualizarán; los mínimos existentes solo cambiarán si el CSV incluye minimum_quantity.`);
    } catch (error) {
      setImportRows([]);
      setImportMessage(error instanceof Error ? error.message : "No se pudo procesar el CSV.");
    }
  };

  const importCsv = async () => {
    setImporting(true);
    const result = await importInventoryCsvAction(categoryId, importRows);
    setImportMessage(result.error || "Importación completada.");
    setImporting(false);
    if (result.success) window.location.reload();
  };

  const exportCsv = () => {
    const rows = [
      ["name", "quantity", "minimum_quantity", "attribute"].join(","),
      ...items.map((item) => [
        csvEscape(item.name),
        item.quantity,
        item.minimum_quantity ?? 5,
        csvEscape(JSON.stringify(item.attribute ?? {})),
      ].join(",")),
    ];
    const url = URL.createObjectURL(new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventario-categoria-${categoryId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const addAttribute = () => setAttributes([...attributes, { key: "", value: "" }]);
  const removeAttribute = (index: number) => {
    setAttributes(attributes.filter((_, i) => i !== index));
  };
  const updateAttribute = (index: number, field: 'key' | 'value', val: string) => {
    const newAttrs = [...attributes];
    newAttrs[index][field] = val;
    setAttributes(newAttrs);
  };

  // 2. Buscador reactivo mejorado para buscar dentro del diccionario de atributos
  const filteredItems = items.filter(item => {
    const term = searchTerm.toLowerCase();
    if (item.name.toLowerCase().includes(term)) return true;
    
    // Buscar dentro de los valores de los atributos
    if (item.attribute) {
      return Object.values(item.attribute).some(val => 
        String(val).toLowerCase().includes(term)
      );
    }
    return false;
  });

  return (
    <Box p={6} bg="var(--soland-surface-08080a)" minH="100vh" color="var(--soland-text-primary)">
      {/* ================= HEADER ================= */}
      <Flex justify="space-between" align="center" mb={6}>
        <HStack gap={4}>
          <Button 
            asChild
            variant="ghost" 
            color="gray.400" 
            _hover={{ color: "yellow.400", bg: "whiteAlpha.100" }}
            px={2}
          >
            <Link href="/dashboard/stock">
              <ArrowLeft size={20} />
            </Link>
          </Button>
          <Text fontSize="2xl" fontWeight="bold" color="var(--soland-text-primary)">
            Gestión de <Text as="span" color="var(--soland-accent-text)">{categoryName}</Text>
          </Text>
        </HStack>
        
        <Box bg="var(--soland-surface-18181b)" px={3} py={1} borderRadius="md" border="1px solid" borderColor="whiteAlpha.200">
          <Text fontSize="sm" color="gray.400">
            Total ítems: <Text as="span" color="var(--soland-text-primary)" fontWeight="bold">{items.length}</Text>
          </Text>
        </Box>
      </Flex>

      <Grid templateColumns={{ base: "1fr", lg: "1fr" }} gap={8}>
        {/* ================= SECCIÓN 1: FORMULARIO ================= */}
        <Box bg="var(--soland-surface-18181b)" p={6} borderRadius="xl" border="1px solid" borderColor="yellow.600" boxShadow="0 4px 20px rgba(0,0,0,0.2)">
          <Text color="var(--soland-accent-text)" fontWeight="bold" fontSize="lg" mb={4}>
            Agregar Nuevo Ítem
          </Text>
          
          <form action={formAction}>
            <input type="hidden" name="category_id" value={categoryId} />
            
            <VStack gap={4} align="stretch">
              <Input 
                name="name"
                placeholder="Nombre del suministro (Ej: Martillo)" 
                bg="var(--soland-surface-black)" border="1px solid" borderColor="whiteAlpha.200" _focus={{ borderColor: "yellow.400" }} required
              />
              
              <Grid templateColumns={{ base: "1fr", md: "1fr 3fr" }} gap={4}>
                <Input 
                  name="quantity"
                  type="number"
                  placeholder="Cant. (Ej: 25)" 
                  bg="var(--soland-surface-black)" border="1px solid" borderColor="whiteAlpha.200" _focus={{ borderColor: "yellow.400" }} required
                />
                <Input 
                  name="observacion"
                  placeholder="Observación (Ej: Martillos de diferentes tamaños)" 
                  bg="var(--soland-surface-black)" border="1px solid" borderColor="whiteAlpha.200" _focus={{ borderColor: "yellow.400" }}
                />
              </Grid>

              <Box border="1px dashed" borderColor="whiteAlpha.300" p={4} borderRadius="md" bg="blackAlpha.300">
                <Text color="gray.400" fontSize="sm" mb={3} fontWeight="bold">
                  Atributos Personalizados (Opcional)
                </Text>
                
                {attributes.map((attr, idx) => (
                  <Flex gap={2} mb={2} key={idx} align="center">
                    <Input 
                      name="attr_keys"
                      placeholder="Propiedad (Ej: marca)" 
                      value={attr.key} 
                      onChange={(e) => updateAttribute(idx, 'key', e.target.value)} 
                      bg="var(--soland-surface-black)" size="sm" border="1px solid" borderColor="whiteAlpha.200"
                    />
                    <Input 
                      name="attr_values"
                      placeholder="Valor (Ej: Stanley)" 
                      value={attr.value} 
                      onChange={(e) => updateAttribute(idx, 'value', e.target.value)} 
                      bg="var(--soland-surface-black)" size="sm" border="1px solid" borderColor="whiteAlpha.200"
                    />
                    <Button type="button" onClick={() => removeAttribute(idx)} variant="ghost" size="sm" color="red.400" px={2}>
                      <Trash2 size={16} />
                    </Button>
                  </Flex>
                ))}

                <Button type="button" onClick={addAttribute} size="xs" variant="ghost" color="var(--soland-accent-text)" mt={1}>
                  <Plus size={14} style={{ marginRight: '4px' }}/> Añadir propiedad
                </Button>
              </Box>

              {state?.error && <Text color="red.400" fontSize="sm">{state.error}</Text>}
              {state?.success && <Text color="green.400" fontSize="sm">Registrado con éxito.</Text>}

              <Button type="submit" w="full" bg="whiteAlpha.200" color="var(--soland-text-primary)" _hover={{ bg: "yellow.400", color: "black" }} mt={2} loading={isPending} display="flex" gap={2}>
                <Plus size={18} /> Registrar Ingreso
              </Button>
            </VStack>
          </form>
        </Box>

        {/* ================= SECCIÓN 2: LISTA DE SUMINISTROS ================= */}
        <Box bg="var(--soland-surface-18181b)" p={6} borderRadius="xl" border="1px solid" borderColor="whiteAlpha.200">
          <Flex justify="space-between" align="center" mb={4}>
            <HStack gap={2}>
              <List color="var(--soland-accent-text)" size={20} />
              <Text color="var(--soland-accent-text)" fontWeight="bold" fontSize="lg">
                Inventario Actual
              </Text>
            </HStack>
          </Flex>

          <Box position="relative" mb={6}>
            <Box position="absolute" left={3} top="50%" transform="translateY(-50%)" color="var(--soland-accent-text)">
              <Search size={18} />
            </Box>
            <Input 
              placeholder="Buscar por nombre, marca u observaciones..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              pl={10} 
              bg="var(--soland-surface-black)"
              border="1px solid"
              borderColor="yellow.600"
              _focus={{ borderColor: "yellow.400", boxShadow: "0 0 0 1px #eab308" }}
            />
          </Box>

          <Flex gap={2} mb={4} wrap="wrap">
            <Button size="sm" variant="outline" onClick={exportCsv}>
              Exportar CSV
            </Button>
            {canManageInventory && (
              <>
                <Input
                  type="file"
                  accept=".csv,text/csv"
                  aria-label="Seleccionar CSV de inventario"
                  maxW="sm"
                  size="sm"
                  onChange={(event) => void previewCsv(event.target.files?.[0])}
                />
                {importRows.length > 0 && (
                  <Button size="sm" colorPalette="yellow" loading={importing} onClick={importCsv}>
                    Importar {importRows.length} filas
                  </Button>
                )}
              </>
            )}
          </Flex>
          {importMessage && (
            <Text role="status" color={importRows.length > 0 || importMessage === "Importación completada." ? "green.300" : "orange.300"} mb={3} fontSize="sm">
              {importMessage}
            </Text>
          )}

          <Grid templateColumns={{ base: "1.5fr .8fr", md: "2fr .8fr 1fr 2fr" }} px={4} py={3} bg="var(--soland-surface-27272a)" borderRadius="md" mb={2}>
            <Text fontSize="sm" fontWeight="bold" color="gray.400">Ítem y Atributos</Text>
            <Text fontSize="sm" fontWeight="bold" color="gray.400">Cantidad</Text>
            <Text display={{ base: "none", md: "block" }} fontSize="sm" fontWeight="bold" color="gray.400">Mínimo</Text>
            <Text fontSize="sm" fontWeight="bold" color="gray.400">Observaciones</Text>
          </Grid>

          <VStack align="stretch" gap={2}>
            {filteredItems.length > 0 ? (
              filteredItems.map((item) => {
                // Separar observaciones de los otros atributos para renderizarlos distinto
                const obs = item.attribute?.observaciones || item.attribute?.observacion || "-";
                
                return (
                  <Grid 
                    key={item.id}
                    templateColumns={{ base: "1.5fr .8fr", md: "2fr .8fr 1fr 2fr" }}
                    px={4} 
                    py={3} 
                    bg="var(--soland-surface-black)"
                    borderRadius="md"
                    border="1px solid"
                    borderColor="whiteAlpha.100"
                    alignItems="start"
                    _hover={{ borderColor: "whiteAlpha.300" }}
                  >
                    <Box>
                      <Text fontWeight="medium" color="var(--soland-text-primary)">{item.name}</Text>
                      {/* 3. Renderizamos las "etiquetas" (badges) de los atributos dinámicos */}
                      {item.attribute && (
                        <Flex flexWrap="wrap" gap={2} mt={2}>
                          {Object.entries(item.attribute)
                            .filter(([k]) => k.toLowerCase() !== 'observaciones' && k.toLowerCase() !== 'observacion')
                            .map(([key, value]) => (
                              <Box key={key} bg="whiteAlpha.200" px={2} py={0.5} borderRadius="sm" border="1px solid" borderColor="whiteAlpha.300">
                                <Text fontSize="xs" color="gray.300">
                                  <Text as="span" color="gray.500" textTransform="capitalize">{key}: </Text>
                                  {String(value)}
                                </Text>
                              </Box>
                            ))}
                        </Flex>
                      )}
                    </Box>
                    
                    {/* Leemos de 'quantity' */}
                    <Box>
                      <Text color={item.quantity <= (item.minimum_quantity ?? 5) ? "orange.300" : "green.400"} fontWeight="bold" fontFamily="mono" mt={0.5}>
                        {item.quantity}
                      </Text>
                      <Text display={{ base: "block", md: "none" }} fontSize="xs" color="gray.500">
                        Mín. {item.minimum_quantity ?? 5}
                      </Text>
                    </Box>

                    <Box display={{ base: "none", md: "block" }}>
                      {canManageInventory ? (
                        <form
                          action={async (formData) => {
                            const minimum = Number(formData.get("minimum_quantity"));
                            const result = await updateMinimumStockAction(String(item.id), minimum);
                            setImportMessage(result.error || "Mínimo actualizado.");
                            if (result.success) window.location.reload();
                          }}
                        >
                          <HStack>
                            <Input
                              name="minimum_quantity"
                              type="number"
                              min={0}
                              defaultValue={item.minimum_quantity ?? 5}
                              aria-label={`Mínimo de stock de ${item.name}`}
                              size="xs"
                              maxW="80px"
                            />
                            <Button size="xs" type="submit" variant="outline">Guardar</Button>
                          </HStack>
                        </form>
                      ) : (
                        <Text color="gray.400">{item.minimum_quantity ?? 5}</Text>
                      )}
                    </Box>
                    
                    {/* Leemos la observación del diccionario */}
                    <Text color="gray.500" fontSize="sm" mt={0.5} truncate>{String(obs)}</Text>
                  </Grid>
                );
              })
            ) : (
              <Box textAlign="center" py={10}>
                <Text color="gray.500">No se encontraron ítems.</Text>
              </Box>
            )}
          </VStack>
        </Box>
      </Grid>
    </Box>
  );
}