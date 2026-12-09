"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Input,
  Stack,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { Download, FileText, Plus, Trash2, Upload, X } from "lucide-react";

type SecurityDocument = {
  id: string;
  title: string;
  category: string;
  notes: string | null;
  original_filename: string;
  file_size: number;
  created_at: string;
};

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ACCEPTED_FILES = ".pdf,.dwg,.dxf,.dwt,.dgn,.step,.stp,.iges,.igs,.stl,.png,.jpg,.jpeg,.tif,.tiff,.doc,.docx,.xls,.xlsx,.csv,.txt";

function formatFileSize(size: number) {
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;
}

async function getResponseError(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body.detail === "string" ? body.detail : fallback;
  } catch {
    return fallback;
  }
}

export default function SecurityDocumentsClient() {
  const [documents, setDocuments] = useState<SecurityDocument[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Procedimientos");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async (): Promise<SecurityDocument[]> => {
    const response = await fetch("/api/security/documents", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(await getResponseError(response, "No se pudieron cargar los documentos."));
    }
    const result = await response.json() as SecurityDocument[];
    if (!Array.isArray(result)) throw new Error("La respuesta de documentos no es válida.");
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    void loadDocuments()
      .then((result) => {
        if (!active) return;
        setDocuments(result);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los documentos.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadDocuments]);

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setError("Selecciona un archivo para subir.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("El archivo no puede superar los 50 MB.");
      return;
    }

    setIsUploading(true);
    setError(null);
    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("category", category);
    formData.append("notes", notes.trim());
    formData.append("file", file);

    try {
      const response = await fetch("/api/security/documents", { method: "POST", body: formData });
      if (!response.ok) {
        throw new Error(await getResponseError(response, "No se pudo subir el archivo."));
      }
      const savedDocument = await response.json() as SecurityDocument;
      setDocuments((current) => [savedDocument, ...current]);
      setTitle("");
      setCategory("Procedimientos");
      setNotes("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setIsFormOpen(false);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo subir el archivo.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (document: SecurityDocument) => {
    if (!window.confirm(`¿Eliminar "${document.title}"?`)) return;
    setDeletingId(document.id);
    setError(null);
    try {
      const response = await fetch(`/api/security/documents/${encodeURIComponent(document.id)}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(await getResponseError(response, "No se pudo eliminar el archivo."));
      }
      setDocuments((current) => current.filter((item) => item.id !== document.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar el archivo.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Box id="documentacion-panel" bg="var(--soland-surface-111214)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="xl" p={4}>
      <Flex justify="space-between" align={{ base: "flex-start", md: "center" }} gap={3} mb={4} direction={{ base: "column", md: "row" }}>
        <Box>
          <Heading as="h3" size="md">Documentación de Seguridad</Heading>
          <Text color="gray.400" fontSize="sm" mt={1}>Archivos de hasta 50 MB, como PDF, Office, imágenes y planos CAD.</Text>
        </Box>
        <Button size="sm" colorScheme="yellow" onClick={() => setIsFormOpen((open) => !open)}>
          <HStack gap={2}>
            {isFormOpen ? <X size={15} /> : <Upload size={15} />}
            <Text>{isFormOpen ? "Cancelar" : "Subir archivo"}</Text>
          </HStack>
        </Button>
      </Flex>

      {error && (
        <Box role="alert" bg="red.500/10" border="1px solid" borderColor="red.400" color="red.200" p={3} borderRadius="lg" mb={4}>
          {error}
        </Box>
      )}

      {isFormOpen && (
        <Box bg="var(--soland-surface-0b0b0c)" border="1px solid" borderColor="whiteAlpha.100" borderRadius="lg" p={4} mb={4}>
          <form onSubmit={handleUpload}>
            <VStack align="stretch" gap={3}>
              <Box>
                <Text fontSize="sm" color="gray.400" mb={1}>Nombre del documento</Text>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required />
              </Box>
              <Box>
                <Text fontSize="sm" color="gray.400" mb={1}>Categoría</Text>
                <select value={category} onChange={(event) => setCategory(event.target.value)} style={{ width: "100%", background: "var(--soland-surface-0b0b0c)", color: "var(--soland-text-primary)", border: "1px solid var(--soland-border-subtle)", borderRadius: "8px", padding: "8px 12px" }}>
                  <option>Procedimientos</option>
                  <option>Inspecciones</option>
                  <option>Permisos</option>
                  <option>Capacitación</option>
                  <option>Otros</option>
                </select>
              </Box>
              <Box>
                <Text fontSize="sm" color="gray.400" mb={1}>Comentario</Text>
                <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={5000} rows={3} />
              </Box>
              <Box>
                <Text fontSize="sm" color="gray.400" mb={1}>Archivo</Text>
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILES}
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  required
                />
              </Box>
              <Button type="submit" colorScheme="yellow" loading={isUploading} disabled={isUploading || !file}>
                <HStack gap={2}><Plus size={16} /><Text>Guardar documento</Text></HStack>
              </Button>
            </VStack>
          </form>
        </Box>
      )}

      {isLoading ? (
        <Text color="gray.400">Cargando documentos...</Text>
      ) : error ? null : documents.length === 0 ? (
        <Box textAlign="center" bg="var(--soland-surface-0b0b0c)" borderRadius="lg" p={6}>
          <FileText size={22} />
          <Text color="gray.400" mt={2}>Aún no hay documentos cargados.</Text>
        </Box>
      ) : (
        <Stack gap={3}>
          {documents.map((document) => (
            <Flex key={document.id} justify="space-between" align={{ base: "flex-start", md: "center" }} gap={3} direction={{ base: "column", md: "row" }} bg="var(--soland-surface-0b0b0c)" borderRadius="lg" p={3} border="1px solid" borderColor="whiteAlpha.100">
              <HStack gap={3} align="flex-start">
                <Box bg="blue.500/10" color="blue.300" borderRadius="md" p={2}>
                  <FileText size={16} />
                </Box>
                <Box>
                  <Text fontWeight="bold">{document.title}</Text>
                  <HStack gap={2} mt={1} flexWrap="wrap">
                    <Badge colorScheme="yellow">{document.category}</Badge>
                    <Text fontSize="sm" color="gray.400">{document.original_filename} · {formatFileSize(document.file_size)}</Text>
                  </HStack>
                  {document.notes && <Text fontSize="sm" color="gray.400" mt={1}>{document.notes}</Text>}
                </Box>
              </HStack>
              <HStack>
                <Button size="sm" variant="outline" colorScheme="yellow" onClick={() => window.open(`/api/security/documents/${encodeURIComponent(document.id)}/file`, "_blank", "noopener,noreferrer")}>
                  <HStack gap={2}><Download size={15} /><Text>Descargar</Text></HStack>
                </Button>
                <Button size="sm" variant="ghost" colorScheme="red" aria-label={`Eliminar ${document.title}`} loading={deletingId === document.id} disabled={deletingId !== null} onClick={() => void handleDelete(document)}>
                  <Trash2 size={16} />
                </Button>
              </HStack>
            </Flex>
          ))}
        </Stack>
      )}
    </Box>
  );
}
