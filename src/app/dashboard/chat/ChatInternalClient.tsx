"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Flex,
  Heading,
  Text,
  VStack,
  HStack,
  Input,
  Button,
  Spinner,
  Badge,
  Link,
  Image,
} from "@chakra-ui/react";
import { SendHorizonal, MessageSquareText, FileText, HelpCircle, Smile, Users, UserRound, Search, Pin, Paperclip, CornerUpLeft, X, Mic, Square, Pencil, Trash2, ClipboardList, Check, Plus, PhoneCall, ContactRound } from "lucide-react";
import { createOperationalTaskAction } from "@/actions/operations";
import { hasModuleAccess } from "@/lib/permissions";

interface CurrentUser {
  id: string;
  username: string;
  level: number;
  email: string;
  permissions?: string[] | null;
}

interface ChatMessage {
  id: string;
  content: string;
  sender_id: string;
  recipient_id?: string | null;
  group_id?: string | null;
  created_at: string;
  sender_username?: string | null;
  message_type?: string;
  reference_title?: string | null;
  reference_url?: string | null;
  reply_to_id?: string | null;
  reply_to?: { id: string; content: string; sender_username?: string | null } | null;
  attachments?: ChatAttachment[];
  reactions?: ChatReaction[];
  is_read_by_me?: boolean;
  delivery_status?: "sent" | "delivered" | "read";
  edited_at?: string | null;
  is_deleted?: boolean;
}

interface ChatAttachment {
  id: string;
  filename: string;
  content_type: string;
  file_size: number;
  url: string;
}

interface ChatReaction {
  emoji: string;
  count: number;
  reacted_by_me: boolean;
}

interface ChatUser {
  id: string;
  username: string;
  nombre_completo?: string | null;
  department?: string | null;
  cargo?: string | null;
  photo_path?: string | null;
  is_online?: boolean;
}

interface ChatGroup {
  id: string;
  name: string;
  created_by_id: string;
  member_count: number;
  is_admin: boolean;
  members: (ChatUser & { role: string })[];
}

type ConversationFilter = "all" | "unread" | "pinned" | "online";

function groupConversationKey(groupId: string) {
  return `g${groupId.replace(/-/g, "")}`;
}

function groupIdFromConversationKey(conversationId: string) {
  if (!/^g[0-9a-f]{32}$/i.test(conversationId)) return null;
  const hex = conversationId.slice(1);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function messageMatchesConversation(message: ChatMessage, conversationId: string, currentUserId: string) {
  if (conversationId === "group") return !message.recipient_id && !message.group_id;
  const groupId = groupIdFromConversationKey(conversationId);
  if (groupId) return message.group_id === groupId;
  return !message.group_id
    && Boolean(message.recipient_id)
    && (message.sender_id === conversationId || message.recipient_id === conversationId)
    && (message.sender_id === currentUserId || message.recipient_id === currentUserId);
}

const quickReports = [
  {
    title: "Reporte de seguridad",
    url: "/dashboard/seguridad-permisos",
    template: "Necesito revisar el reporte de seguridad del turno y confirmar si quedó todo resuelto.",
  },
  {
    title: "Inventario",
    url: "/dashboard/stock",
    template: "Necesito información del stock disponible en almacén y los movimientos recientes.",
  },
  {
    title: "Personal",
    url: "/dashboard/personal",
    template: "Quiero revisar el estado de la dotación y la disponibilidad del personal.",
  },
  {
    title: "Vehículos",
    url: "/dashboard/vehiculos",
    template: "Necesito un resumen de los vehículos y sus condiciones actuales.",
  },
];

type StickerCategory = "reacciones" | "equipo" | "operaciones";

const stickerCategories: { id: StickerCategory | "todos"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "reacciones", label: "Reacciones" },
  { id: "equipo", label: "Equipo" },
  { id: "operaciones", label: "Operaciones" },
];

const chatStickers: { value: string; label: string; category: StickerCategory; asset?: string }[] = [
  { value: "sticker:wave", label: "Hola", category: "equipo", asset: "wave.svg" },
  { value: "sticker:approved", label: "Aprobado", category: "reacciones", asset: "approved.svg" },
  { value: "sticker:thanks", label: "Gracias", category: "equipo", asset: "thanks.svg" },
  { value: "sticker:route", label: "En camino", category: "operaciones", asset: "route.svg" },
  { value: "sticker:delivered", label: "Entregado", category: "operaciones", asset: "delivered.svg" },
  { value: "sticker:safety", label: "Seguridad primero", category: "operaciones", asset: "safety.svg" },
  { value: "👋", label: "Hola", category: "equipo" },
  { value: "👍", label: "Aprobado", category: "reacciones" },
  { value: "👏", label: "Aplausos", category: "reacciones" },
  { value: "🙌", label: "¡Vamos!", category: "reacciones" },
  { value: "💪", label: "Tú puedes", category: "equipo" },
  { value: "❤️", label: "Con cariño", category: "reacciones" },
  { value: "😂", label: "Risa", category: "reacciones" },
  { value: "🥳", label: "Celebración", category: "reacciones" },
  { value: "🔥", label: "Excelente", category: "reacciones" },
  { value: "✅", label: "Listo", category: "operaciones" },
  { value: "🎉", label: "¡Felicitaciones!", category: "equipo" },
  { value: "🚗", label: "Vehículo", category: "operaciones" },
  { value: "🛠️", label: "En mantenimiento", category: "operaciones" },
  { value: "🚚", label: "En ruta", category: "operaciones" },
  { value: "📦", label: "Paquete", category: "operaciones" },
  { value: "⚠️", label: "Atención", category: "operaciones" },
  { value: "🦺", label: "Seguridad primero", category: "operaciones" },
  { value: "🌟", label: "¡Excelente trabajo!", category: "equipo" },
  { value: "🙏", label: "Gracias", category: "equipo" },
  { value: "🤝", label: "Cuenta conmigo", category: "equipo" },
  { value: "⏳", label: "En proceso", category: "operaciones" },
  { value: "📣", label: "Aviso importante", category: "operaciones" },
  { value: "😎", label: "Todo bajo control", category: "equipo" },
  { value: "👀", label: "Lo estoy revisando", category: "operaciones" },
];
const chatStickerValues = new Set(chatStickers.map((sticker) => sticker.value));

function messagePreviewText(content: string) {
  const sticker = chatStickers.find((item) => item.value === content);
  return sticker ? `Sticker · ${sticker.label}` : content;
}

function parseChatDate(value: string) {
  return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
}

const typeStyles: Record<string, { label: string; color: string; bg: string }> = {
  info: { label: "Información", color: "gray.200", bg: "whiteAlpha.200" },
  question: { label: "Pregunta", color: "blue.200", bg: "blue.900" },
  report: { label: "Reporte", color: "orange.200", bg: "orange.900" },
  update: { label: "Actualización", color: "green.200", bg: "green.900" },
  alert: { label: "Alerta", color: "red.200", bg: "red.900" },
};

export function ChatInternalClient({ currentUser, compact = false }: { currentUser: CurrentUser; compact?: boolean }) {
  const canCreateTasks = hasModuleAccess(currentUser.level, currentUser.permissions, "tareas");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [messageType, setMessageType] = useState("info");
  const [selectedReport, setSelectedReport] = useState<(typeof quickReports)[number] | null>(null);
  const [chatUsers, setChatUsers] = useState<ChatUser[]>([]);
  const [chatUsersLoading, setChatUsersLoading] = useState(true);
  const [chatUsersError, setChatUsersError] = useState("");
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([]);
  const [chatGroupsError, setChatGroupsError] = useState("");
  const [conversation, setConversation] = useState("group");
  const [userSearch, setUserSearch] = useState("");
  const [conversationFilter, setConversationFilter] = useState<ConversationFilter>("all");
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ChatGroup | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupMemberDraft, setGroupMemberDraft] = useState<string[]>([]);
  const [savingGroup, setSavingGroup] = useState(false);
  const [showContactProfile, setShowContactProfile] = useState(false);
  const [startingCall, setStartingCall] = useState(false);
  const [callSuccess, setCallSuccess] = useState("");
  const [showQuickReports, setShowQuickReports] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [stickerCategory, setStickerCategory] = useState<StickerCategory | "todos">("todos");
  const [stickerSearch, setStickerSearch] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [taskPendingId, setTaskPendingId] = useState<string | null>(null);
  const [taskSuccess, setTaskSuccess] = useState("");
  const [pinnedConversations, setPinnedConversations] = useState<Set<string>>(new Set());
  const [unreadCounts, setUnreadCounts] = useState<{ group: number; users: Record<string, number> }>({ group: 0, users: {} });
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageSearch, setMessageSearch] = useState("");
  const [searchResults, setSearchResults] = useState<ChatMessage[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [sendError, setSendError] = useState("");
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [typingByConversation, setTypingByConversation] = useState<Record<string, string>>({});
  const [renderTime, setRenderTime] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const shouldStickToBottom = useRef(true);
  const activeConversationRef = useRef("group");
  const readMessageIdsRef = useRef(new Set<string>());
  const typingTimeoutRef = useRef<number | null>(null);
  const typingConversationRef = useRef<string | null>(null);
  const typingIndicatorTimeoutsRef = useRef<Record<string, number>>({});
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingTimeoutRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);

  useEffect(() => {
    const updateTime = () => setRenderTime(Date.now());
    updateTime();
    const interval = window.setInterval(updateTime, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const loadMessages = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/", {
        credentials: "include",
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        setMessages(data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadChatUsers = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/users", { credentials: "include", cache: "no-store" });
      if (!response.ok) {
        throw new Error(`No se pudieron cargar los contactos (HTTP ${response.status}).`);
      }
      const users = await response.json() as ChatUser[];
      if (!Array.isArray(users)) throw new Error("La lista de contactos recibida no es válida.");
      setChatUsers(users);
      setChatUsersError("");
    } catch (error) {
      console.error(error);
      setChatUsersError(error instanceof Error ? error.message : "No se pudieron cargar los contactos.");
    } finally {
      setChatUsersLoading(false);
    }
  }, []);

  const loadChatGroups = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/groups", { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error(`No se pudieron cargar los grupos (HTTP ${response.status}).`);
      const groups = await response.json() as ChatGroup[];
      if (!Array.isArray(groups)) throw new Error("La lista de grupos recibida no es válida.");
      setChatGroups(groups);
      setChatGroupsError("");
    } catch (error) {
      console.error(error);
      setChatGroupsError(error instanceof Error ? error.message : "No se pudieron cargar los grupos.");
    }
  }, []);

  const loadChatState = useCallback(async () => {
    try {
      const [unreadResponse, pinsResponse] = await Promise.all([
        fetch("/api/chat/unread", { credentials: "include", cache: "no-store" }),
        fetch("/api/chat/pins", { credentials: "include", cache: "no-store" }),
      ]);
      if (unreadResponse.ok) setUnreadCounts(await unreadResponse.json());
      if (pinsResponse.ok) {
        const data = await pinsResponse.json();
        setPinnedConversations(new Set(data.conversation_ids ?? []));
      }
    } catch (error) {
      console.error(error);
    }
  }, []);

  const sendTypingStatus = useCallback(async (conversationId: string, isTyping: boolean) => {
    const groupId = groupIdFromConversationKey(conversationId);
    try {
      const response = await fetch("/api/chat/typing", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient_id: conversationId === "group" || groupId ? null : conversationId,
          group_id: groupId,
          is_typing: isTyping,
        }),
      });
      if (!response.ok) console.warn(`No se pudo actualizar el indicador de escritura (HTTP ${response.status}).`);
    } catch (error) {
      console.warn("No se pudo actualizar el indicador de escritura.", error);
    }
  }, []);

  const stopTyping = useCallback(() => {
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    const activeTypingConversation = typingConversationRef.current;
    typingConversationRef.current = null;
    if (activeTypingConversation) void sendTypingStatus(activeTypingConversation, false);
  }, [sendTypingStatus]);

  useEffect(() => {
    const initialMessagesLoad = window.setTimeout(() => void loadMessages(), 0);
    const initialUsersLoad = window.setTimeout(() => void loadChatUsers(), 0);
    const initialGroupsLoad = window.setTimeout(() => void loadChatGroups(), 0);
    const initialChatStateLoad = window.setTimeout(() => void loadChatState(), 0);
    const interval = setInterval(() => {
      void loadMessages();
      void loadChatState();
      void loadChatUsers();
      void loadChatGroups();
    }, 15000);

    const eventSource = new EventSource("/api/chat/stream", { withCredentials: true });
    eventSource.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(event.data || "{}") as {
          kind?: string;
          data?: ChatMessage;
          message_id?: string;
          delivery_status?: ChatMessage["delivery_status"];
          reactions?: ChatReaction[];
          conversation_id?: string;
          sender_id?: string;
          sender_username?: string;
          is_typing?: boolean;
          group_id?: string;
        };
        if (payload.kind === "message" && payload.data) {
          const message = payload.data;
          setMessages((previous) => previous.some((item) => item.id === message.id)
            ? previous.map((item) => item.id === message.id ? message : item)
            : [...previous, message]);
          const messageConversation = message.group_id
            ? groupConversationKey(message.group_id)
            : message.recipient_id
            ? message.sender_id === currentUser.id ? message.recipient_id : message.sender_id
            : "group";
          if (message.sender_id !== currentUser.id && (
            messageConversation !== activeConversationRef.current || document.visibilityState !== "visible"
          )) {
            setUnreadCounts((previous) => messageConversation === "group"
              ? { ...previous, group: previous.group + 1 }
              : { ...previous, users: { ...previous.users, [messageConversation]: (previous.users[messageConversation] ?? 0) + 1 } });
          }
          if (messageConversation === activeConversationRef.current) shouldStickToBottom.current = true;
        } else if ((payload.kind === "message_updated" || payload.kind === "message_deleted") && payload.data) {
          setMessages((previous) => previous.map((message) => message.id === payload.data?.id ? payload.data : message));
        } else if (payload.kind === "status" && payload.message_id) {
          setMessages((previous) => previous.map((message) => message.id === payload.message_id
            ? { ...message, delivery_status: payload.delivery_status }
            : message));
        } else if (payload.kind === "reaction" && payload.message_id) {
          setMessages((previous) => previous.map((message) => message.id === payload.message_id
            ? { ...message, reactions: payload.reactions ?? [] }
            : message));
        } else if (payload.kind === "group_updated") {
          void loadChatGroups();
        } else if (payload.kind === "typing" && payload.conversation_id && payload.sender_id !== currentUser.id) {
          const conversationId = payload.conversation_id;
          const oldTimeout = typingIndicatorTimeoutsRef.current[conversationId];
          if (oldTimeout !== undefined) window.clearTimeout(oldTimeout);
          if (payload.is_typing) {
            setTypingByConversation((previous) => ({
              ...previous,
              [conversationId]: payload.sender_username || "Alguien",
            }));
            typingIndicatorTimeoutsRef.current[conversationId] = window.setTimeout(() => {
              setTypingByConversation((previous) => {
                const next = { ...previous };
                delete next[conversationId];
                return next;
              });
              delete typingIndicatorTimeoutsRef.current[conversationId];
            }, 3500);
          } else {
            setTypingByConversation((previous) => {
              const next = { ...previous };
              delete next[conversationId];
              return next;
            });
            delete typingIndicatorTimeoutsRef.current[conversationId];
          }
        }
      } catch (error) {
        console.error("No se pudo procesar un evento del chat.", error);
      }
    });

    return () => {
      window.clearTimeout(initialMessagesLoad);
      window.clearTimeout(initialUsersLoad);
      window.clearTimeout(initialGroupsLoad);
      window.clearTimeout(initialChatStateLoad);
      clearInterval(interval);
      eventSource.close();
      Object.values(typingIndicatorTimeoutsRef.current).forEach((timeout) => window.clearTimeout(timeout));
      typingIndicatorTimeoutsRef.current = {};
    };
  }, [loadMessages, loadChatUsers, loadChatGroups, loadChatState, currentUser.id]);

  useEffect(() => () => stopTyping(), [stopTyping]);

  useEffect(() => {
    if (!recordingVoice) return;
    const timer = window.setInterval(() => setRecordingSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recordingVoice]);

  useEffect(() => () => {
    discardRecordingRef.current = true;
    if (recordingTimeoutRef.current !== null) window.clearTimeout(recordingTimeoutRef.current);
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    const refreshVisibleChat = () => {
      if (document.visibilityState === "visible") {
        void loadMessages();
        void loadChatState();
      }
    };
    document.addEventListener("visibilitychange", refreshVisibleChat);
    return () => document.removeEventListener("visibilitychange", refreshVisibleChat);
  }, [loadMessages, loadChatState]);

  const handleSend = async (contentOverride?: string) => {
    const content = (contentOverride ?? draft).trim();
    const isSticker = chatStickerValues.has(content);
    if (editingMessage && contentOverride) return;
    if ((!content && selectedFiles.length === 0) || sending) return;
    if (editingMessage && (!content || selectedFiles.length > 0)) return;

    setSending(true);
    setSendError("");
    stopTyping();
    try {
      if (editingMessage) {
        const response = await fetch(`/api/chat/messages/${encodeURIComponent(editingMessage.id)}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { detail?: string };
          throw new Error(data.detail || "No se pudo editar el mensaje.");
        }
        const updated = await response.json() as ChatMessage;
        setMessages((previous) => previous.map((message) => message.id === updated.id ? updated : message));
        setDraft("");
        setEditingMessage(null);
        shouldStickToBottom.current = true;
        return;
      }

      const payload = {
        content,
        message_type: isSticker ? "info" : messageType,
        recipient_id: conversation === "group" || groupIdFromConversationKey(conversation) ? null : conversation,
        group_id: groupIdFromConversationKey(conversation),
        reference_title: isSticker ? null : selectedReport?.title ?? null,
        reference_url: isSticker ? null : selectedReport?.url ?? null,
        reply_to_id: replyTo?.id ?? null,
      };
      let body: BodyInit;
      const headers: Record<string, string> = {};
      if (selectedFiles.length) {
        const formData = new FormData();
        Object.entries(payload).forEach(([key, value]) => formData.append(key, value ?? ""));
        selectedFiles.forEach((file) => formData.append("files", file));
        body = formData;
      } else {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(payload);
      }
      const response = await fetch("/api/chat/", {
        method: "POST",
        headers,
        credentials: "include",
        body,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { detail?: string };
        throw new Error(data.detail || "No se pudo enviar el mensaje.");
      }
      const msg = await response.json() as ChatMessage;
      setMessages((prev) => prev.some((item) => item.id === msg.id) ? prev : [...prev, msg]);
      if (!isSticker) {
        setDraft("");
        setMessageType("info");
        setSelectedReport(null);
      }
      setSelectedFiles([]);
      if (!isSticker) setReplyTo(null);
      setShowStickers(false);
      shouldStickToBottom.current = true;
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  };

  const sortedMessages = useMemo(() => messages
    .filter((message) => messageMatchesConversation(message, conversation, currentUser.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)), [messages, conversation, currentUser.id]);

  useEffect(() => {
    const unreadMessages = messages.filter((message) =>
      messageMatchesConversation(message, conversation, currentUser.id)
      && message.sender_id !== currentUser.id
      && !message.is_read_by_me
      && !readMessageIdsRef.current.has(message.id),
    );
    if (!unreadMessages.length || document.visibilityState !== "visible") return;

    const messageIds = unreadMessages.map((message) => message.id);
    messageIds.forEach((id) => readMessageIdsRef.current.add(id));
    setUnreadCounts((previous) => conversation === "group"
      ? { ...previous, group: 0 }
      : { ...previous, users: { ...previous.users, [conversation]: 0 } });
    void fetch("/api/chat/read", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message_ids: messageIds }),
    }).then(async (response) => {
      if (!response.ok) throw new Error("No se pudieron marcar los mensajes como leídos.");
      const data = await response.json() as { read_message_ids?: string[] };
      const readIds = new Set(data.read_message_ids ?? []);
      setMessages((previous) => previous.map((message) => readIds.has(message.id)
        ? { ...message, is_read_by_me: true }
        : message));
    }).catch((error: unknown) => {
      messageIds.forEach((id) => readMessageIdsRef.current.delete(id));
      console.error(error);
    });
  }, [messages, conversation, currentUser.id]);

  useEffect(() => {
    const query = messageSearch.trim();
    if (!showMessageSearch || !query) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError("");
      void fetch(`/api/chat/search?q=${encodeURIComponent(query)}&conversation_id=${encodeURIComponent(conversation)}`, {
        credentials: "include",
        cache: "no-store",
      }).then(async (response) => {
        if (!response.ok) throw new Error("No se pudo buscar en esta conversación.");
        const data = await response.json() as ChatMessage[];
        if (active) setSearchResults(data);
      }).catch((error: unknown) => {
        if (active) setSearchError(error instanceof Error ? error.message : "No se pudo buscar en esta conversación.");
      }).finally(() => {
        if (active) setSearchLoading(false);
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [messageSearch, showMessageSearch, conversation]);

  const togglePin = async () => {
    const pinned = pinnedConversations.has(conversation);
    try {
      const response = await fetch("/api/chat/pins", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: conversation, pinned: !pinned }),
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null) as { detail?: unknown } | null;
        const detail = typeof errorBody?.detail === "string"
          ? errorBody.detail
          : "No se pudo actualizar la conversación fijada.";
        throw new Error(`${detail} (HTTP ${response.status})`);
      }
      setPinnedConversations((previous) => {
        const next = new Set(previous);
        if (pinned) next.delete(conversation);
        else next.add(conversation);
        return next;
      });
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo actualizar la conversación fijada.");
    }
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    try {
      const response = await fetch(`/api/chat/messages/${encodeURIComponent(messageId)}/reactions`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      if (!response.ok) throw new Error("No se pudo guardar la reacción.");
      const reactions = await response.json() as ChatReaction[];
      setMessages((previous) => previous.map((message) => message.id === messageId ? { ...message, reactions } : message));
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo guardar la reacción.");
    }
  };

  const removeMessage = async (message: ChatMessage) => {
    if (!window.confirm("¿Eliminar este mensaje para todos los participantes?")) return;
    setSendError("");
    try {
      const response = await fetch(`/api/chat/messages/${encodeURIComponent(message.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { detail?: string };
        throw new Error(data.detail || "No se pudo eliminar el mensaje.");
      }
      const deleted = await response.json() as ChatMessage;
      setMessages((previous) => previous.map((item) => item.id === deleted.id ? deleted : item));
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo eliminar el mensaje.");
    }
  };

  const createTaskFromMessage = async (message: ChatMessage) => {
    setTaskPendingId(message.id);
    setTaskSuccess("");
    setSendError("");
    const formData = new FormData();
    const title = message.content.trim().replace(/\s+/g, " ").slice(0, 180)
      || `Seguimiento de mensaje de ${message.sender_username || "chat"}`;
    formData.set("title", title);
    formData.set("description", message.content);
    formData.set("priority", message.message_type === "alert" ? "high" : "normal");
    formData.set("timezone_offset_minutes", String(new Date().getTimezoneOffset()));
    formData.set("related_module", "chat");
    formData.set("related_id", message.id);
    try {
      const result = await createOperationalTaskAction(null, formData);
      if (result.error) {
        setSendError(result.error);
        return;
      }
      setTaskSuccess("Tarea creada desde el mensaje.");
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo crear la tarea.");
    } finally {
      setTaskPendingId(null);
    }
  };

  const selectedUser = chatUsers.find((user) => user.id === conversation);
  const selectedGroupId = groupIdFromConversationKey(conversation);
  const selectedGroup = chatGroups.find((group) => group.id === selectedGroupId);
  const activeTypist = typingByConversation[conversation];
  const onlineUserCount = chatUsers.filter((user) => user.is_online).length;
  const conversationTitle = conversation === "group"
    ? "Grupo general"
    : selectedGroup?.name || selectedUser?.nombre_completo || selectedUser?.username || "Conversación";
  const searchTerm = userSearch.trim().toLowerCase();
  const matchesConversationFilter = (key: string, isOnline = false) => {
    if (conversationFilter === "unread") {
      return key === "group"
        ? unreadCounts.group > 0
        : (unreadCounts.users[key] ?? 0) > 0;
    }
    if (conversationFilter === "pinned") return pinnedConversations.has(key);
    if (conversationFilter === "online") return isOnline;
    return true;
  };
  const filteredUsers = chatUsers.filter((user) => {
    const matchesSearch = !searchTerm
      || `${user.username} ${user.nombre_completo ?? ""} ${user.department ?? ""} ${user.cargo ?? ""}`.toLowerCase().includes(searchTerm);
    return matchesSearch && matchesConversationFilter(user.id, Boolean(user.is_online));
  });
  const sortedChatUsers = [...filteredUsers].sort((a, b) =>
    Number(pinnedConversations.has(b.id)) - Number(pinnedConversations.has(a.id)),
  );
  const filteredGroups = chatGroups.filter((group) => {
    const groupKey = groupConversationKey(group.id);
    const memberNames = group.members.map((member) => `${member.nombre_completo ?? ""} ${member.username}`).join(" ");
    const matchesSearch = !searchTerm || `${group.name} ${memberNames}`.toLowerCase().includes(searchTerm);
    return matchesSearch && matchesConversationFilter(groupKey);
  });
  const showGeneralGroup = (!searchTerm || "grupo general conversacion equipo".includes(searchTerm))
    && matchesConversationFilter("group");
  useEffect(() => {
    if (!selectedGroupId || chatGroups.some((group) => group.id === selectedGroupId)) return;
    setConversation("group");
    activeConversationRef.current = "group";
    setMessages((previous) => previous.filter((message) => message.group_id !== selectedGroupId));
  }, [chatGroups, selectedGroupId]);
  const visibleStickers = chatStickers.filter((sticker) => {
    const matchesCategory = stickerCategory === "todos" || sticker.category === stickerCategory;
    const matchesSearch = `${sticker.label} ${sticker.value}`.toLowerCase().includes(stickerSearch.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  });
  const visibleMessages = showMessageSearch && messageSearch.trim() ? searchResults : sortedMessages;

  const startDirectCall = async () => {
    if (!selectedUser || startingCall) return;
    const callWindow = window.open("about:blank", "_blank");
    if (callWindow) callWindow.opener = null;
    const callUrl = `https://meet.jit.si/soland-${crypto.randomUUID()}`;
    setStartingCall(true);
    setCallSuccess("");
    setSendError("");
    try {
      const response = await fetch("/api/chat/", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: "Te invito a una videollamada.",
          message_type: "update",
          recipient_id: selectedUser.id,
          reference_title: "Unirse a la videollamada",
          reference_url: callUrl,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { detail?: string };
        throw new Error(data.detail || "No se pudo enviar la invitación.");
      }
      const message = await response.json() as ChatMessage;
      setMessages((previous) => previous.some((item) => item.id === message.id) ? previous : [...previous, message]);
      shouldStickToBottom.current = true;
      if (callWindow) {
        callWindow.location.href = callUrl;
      } else {
        setCallSuccess("Invitación enviada. Abre el enlace que quedó en el chat para entrar.");
      }
    } catch (error) {
      callWindow?.close();
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo iniciar la videollamada.");
    } finally {
      setStartingCall(false);
    }
  };

  const applyTemplate = (report: (typeof quickReports)[number]) => {
    setSelectedReport(report);
    setMessageType("report");
    setDraft(report.template);
    setShowQuickReports(false);
  };

  const selectConversation = (id: string) => {
    stopTyping();
    shouldStickToBottom.current = true;
    activeConversationRef.current = id;
    setConversation(id);
    setShowContactProfile(false);
    setSearchResults([]);
    setSearchError("");
    setSearchLoading(false);
  };

  const beginCreateGroup = () => {
    setEditingGroup(null);
    setGroupNameDraft("");
    setGroupMemberDraft([]);
    setShowGroupForm(true);
  };

  const beginEditGroup = (group: ChatGroup) => {
    setEditingGroup(group);
    setGroupNameDraft(group.name);
    setGroupMemberDraft(group.members.map((member) => member.id));
    setShowGroupForm(true);
  };

  const toggleGroupMember = (userId: string) => {
    setGroupMemberDraft((members) => members.includes(userId)
      ? members.filter((memberId) => memberId !== userId)
      : [...members, userId]);
  };

  const saveChatGroup = async () => {
    const name = groupNameDraft.trim();
    if (!name || savingGroup) return;
    setSavingGroup(true);
    setSendError("");
    try {
      const response = await fetch(
        editingGroup ? `/api/chat/groups/${encodeURIComponent(editingGroup.id)}` : "/api/chat/groups",
        {
          method: editingGroup ? "PATCH" : "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, member_ids: groupMemberDraft }),
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { detail?: string };
        throw new Error(data.detail || "No se pudo guardar el grupo.");
      }
      const group = await response.json() as ChatGroup;
      setChatGroups((groups) => [
        group,
        ...groups.filter((item) => item.id !== group.id),
      ]);
      setShowGroupForm(false);
      setEditingGroup(null);
      if (!editingGroup) selectConversation(groupConversationKey(group.id));
    } catch (error) {
      console.error(error);
      setSendError(error instanceof Error ? error.message : "No se pudo guardar el grupo.");
    } finally {
      setSavingGroup(false);
    }
  };

  const addFiles = (files: File[]) => {
    if (!files.length) return;
    const nextFiles = [...selectedFiles, ...files];
    if (nextFiles.length > 5) {
      setSendError("Puedes adjuntar hasta 5 archivos por mensaje.");
      return;
    }
    if (nextFiles.some((file) => file.size > 8 * 1024 * 1024)) {
      setSendError("Cada archivo debe pesar como máximo 8 MB.");
      return;
    }
    if (nextFiles.reduce((total, file) => total + file.size, 0) > 20 * 1024 * 1024) {
      setSendError("El tamaño total de los archivos no puede superar 20 MB.");
      return;
    }
    setSendError("");
    setSelectedFiles(nextFiles);
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    setSendError("");
    if (!value.trim()) {
      stopTyping();
      return;
    }

    const activeConversation = activeConversationRef.current;
    if (typingConversationRef.current !== activeConversation) {
      stopTyping();
      typingConversationRef.current = activeConversation;
      void sendTypingStatus(activeConversation, true);
    }
    if (typingTimeoutRef.current !== null) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(stopTyping, 1200);
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setSendError("Este navegador no permite grabar notas de voz.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      discardRecordingRef.current = false;
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];
      const mimeType = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"]
        .find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      });
      recorder.addEventListener("error", () => {
        setSendError("Ocurrió un error al grabar la nota de voz.");
        if (recorder.state === "recording") recorder.stop();
      });
      recorder.addEventListener("stop", () => {
        const type = recorder.mimeType || "audio/webm";
        const extension = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
        const recording = new File(
          recordingChunksRef.current,
          `nota-de-voz-${Date.now()}.${extension}`,
          { type: type.split(";", 1)[0] },
        );
        if (recording.size && !discardRecordingRef.current) addFiles([recording]);
        recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        mediaRecorderRef.current = null;
        recordingChunksRef.current = [];
        if (!discardRecordingRef.current) {
          setRecordingVoice(false);
          setRecordingSeconds(0);
        }
        if (recordingTimeoutRef.current !== null) {
          window.clearTimeout(recordingTimeoutRef.current);
          recordingTimeoutRef.current = null;
        }
      });
      recorder.start(250);
      setRecordingVoice(true);
      setRecordingSeconds(0);
      recordingTimeoutRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 120_000);
      setSendError("");
    } catch (error) {
      console.error("No se pudo iniciar la grabación de voz.", error);
      setSendError("No se pudo acceder al micrófono. Revisa los permisos del navegador.");
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
  };

  const latestMessageFor = (conversationId?: string) => {
    const matches = messages.filter((message) => conversationId
      ? messageMatchesConversation(message, conversationId, currentUser.id)
      : messageMatchesConversation(message, "group", currentUser.id));
    return matches.sort((a, b) => a.created_at.localeCompare(b.created_at)).pop();
  };
  const groupLatestMessage = latestMessageFor();

  useEffect(() => {
    const container = messagesScrollRef.current;
    if (container && shouldStickToBottom.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [sortedMessages]);

  return (
    <Box className={`internal-chat${compact ? " internal-chat--compact" : ""}`} p={compact ? 0 : { base: 2, md: 4 }} color="var(--soland-text-primary)" h={compact ? "100%" : { base: "min(720px, calc(100dvh - 142px))", md: "min(820px, calc(100dvh - 116px))" }} minH={compact ? 0 : { base: "390px", md: "500px" }}>
      <Flex className="internal-chat__shell" maxW={compact ? "none" : "7xl"} mx="auto" h="100%" bg="var(--soland-surface-0f1012)" border={compact ? "none" : "1px solid"} borderColor="whiteAlpha.100" borderRadius={compact ? "none" : "xl"} boxShadow={compact ? "none" : "0 16px 42px rgba(0,0,0,0.24)"} overflow="hidden">
        {!compact && (
          <Box className="internal-chat__contacts" w="290px" flexShrink={0} bg="var(--soland-surface-0a0a0a)" borderRight="1px solid" borderColor="whiteAlpha.100">
            <Box p={4}>
              <Flex align="center" justify="space-between" mb={4}>
                <Heading size="sm">Conversaciones</Heading>
                <HStack gap={2}>
                  <Badge color="var(--soland-accent-text)" bg="var(--soland-seasonal-glow, rgba(250, 204, 21, 0.12))">{chatUsers.length + chatGroups.length + 1}</Badge>
                  <Button className="internal-chat__tool" size="xs" variant="ghost" onClick={beginCreateGroup} aria-label="Crear grupo" title="Crear grupo">
                    <Plus size={16} />
                  </Button>
                </HStack>
              </Flex>
              <HStack className="internal-chat__search" gap={2} px={3}>
                <Search size={16} />
                <Input
                  aria-label="Buscar conversación"
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Buscar contacto"
                  border="none"
                  _focus={{ boxShadow: "none" }}
                  bg="transparent"
                  color="var(--soland-text-primary)"
                  _placeholder={{ color: "gray.500" }}
                />
              </HStack>
              <HStack className="internal-chat__conversation-filters" gap={1} mt={3}>
                {([
                  ["all", "Todos"],
                  ["unread", "No leídos"],
                  ["pinned", "Fijados"],
                  ["online", "En línea"],
                ] as const).map(([filter, label]) => (
                  <Button
                    key={filter}
                    size="xs"
                    variant={conversationFilter === filter ? "solid" : "ghost"}
                    colorPalette={conversationFilter === filter ? "yellow" : undefined}
                    aria-pressed={conversationFilter === filter}
                    onClick={() => setConversationFilter(filter)}
                  >
                    {label}
                  </Button>
                ))}
              </HStack>
            </Box>
            <Box className="internal-chat__contact-list">
              {showGroupForm ? (
                <Box className="internal-chat__group-form" p={3}>
                  <Text fontSize="sm" fontWeight="bold" mb={2}>{editingGroup ? "Administrar grupo" : "Crear grupo"}</Text>
                  <Input
                    size="sm"
                    value={groupNameDraft}
                    onChange={(event) => setGroupNameDraft(event.target.value)}
                    placeholder="Nombre del grupo"
                    aria-label="Nombre del grupo"
                    maxLength={80}
                  />
                  <Text color="gray.500" fontSize="xs" mt={2} mb={1}>
                    Selecciona integrantes · {groupMemberDraft.length} elegidos
                  </Text>
                  <Box className="internal-chat__group-members">
                    {chatUsers.map((user) => {
                      const selected = groupMemberDraft.includes(user.id);
                      return (
                        <Button
                          key={user.id}
                          size="xs"
                          variant={selected ? "solid" : "ghost"}
                          colorPalette={selected ? "yellow" : undefined}
                          justifyContent="flex-start"
                          aria-pressed={selected}
                          onClick={() => toggleGroupMember(user.id)}
                        >
                          {selected ? <Check size={13} /> : <UserRound size={13} />}
                          {user.nombre_completo || user.username}
                        </Button>
                      );
                    })}
                  </Box>
                  <HStack mt={2}>
                    <Button size="xs" colorPalette="yellow" onClick={() => void saveChatGroup()} disabled={!groupNameDraft.trim() || savingGroup}>
                      {savingGroup ? "Guardando..." : editingGroup ? "Guardar cambios" : "Crear"}
                    </Button>
                    <Button size="xs" variant="ghost" onClick={() => { setShowGroupForm(false); setEditingGroup(null); }}>
                      Cancelar
                    </Button>
                  </HStack>
                </Box>
              ) : null}
              {showGeneralGroup ? (
                <Button className={`internal-chat__contact${conversation === "group" ? " is-active" : ""}`} variant="ghost" onClick={() => selectConversation("group")} aria-pressed={conversation === "group"}>
                  <Box className="internal-chat__avatar internal-chat__avatar--group"><Users size={18} /></Box>
                  <Box className="internal-chat__contact-copy">
                    <Flex justify="space-between" gap={2}>
                      <Text fontWeight="semibold">Grupo general</Text>
                      <HStack gap={1} flexShrink={0}>
                        {pinnedConversations.has("group") ? <Pin size={12} /> : null}
                        {unreadCounts.group > 0 ? <Badge colorScheme="yellow" borderRadius="full">{unreadCounts.group}</Badge> : null}
                        <Text className="internal-chat__contact-time">{groupLatestMessage ? new Date(groupLatestMessage.created_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : ""}</Text>
                      </HStack>
                    </Flex>
                    <Text className="internal-chat__contact-preview">{groupLatestMessage ? messagePreviewText(groupLatestMessage.content) : "Conversación de todo el equipo"}</Text>
                  </Box>
                </Button>
              ) : null}
              <Flex className="internal-chat__contacts-heading" align="center" justify="space-between" px={4} py={2}>
                <Text fontSize="xs" fontWeight="bold" letterSpacing="0.08em" textTransform="uppercase" color="gray.500">
                  Grupos
                </Text>
                <Badge variant="subtle">{chatGroups.length}</Badge>
              </Flex>
              {chatGroupsError ? <Text role="alert" color="red.300" fontSize="xs" px={4} py={2}>{chatGroupsError}</Text> : null}
              {filteredGroups.map((group) => {
                const groupKey = groupConversationKey(group.id);
                const latestMessage = latestMessageFor(groupKey);
                const unreadCount = unreadCounts.users[groupKey] ?? 0;
                return (
                  <Button
                    key={group.id}
                    className={`internal-chat__contact${conversation === groupKey ? " is-active" : ""}`}
                    variant="ghost"
                    onClick={() => selectConversation(groupKey)}
                    aria-pressed={conversation === groupKey}
                  >
                    <Box className="internal-chat__avatar internal-chat__avatar--group"><Users size={18} /></Box>
                    <Box className="internal-chat__contact-copy">
                      <Flex justify="space-between" gap={2}>
                        <Text fontWeight="semibold" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">{group.name}</Text>
                        <HStack gap={1} flexShrink={0}>
                          {pinnedConversations.has(groupKey) ? <Pin size={12} /> : null}
                          {unreadCount > 0 ? <Badge colorScheme="yellow" borderRadius="full">{unreadCount}</Badge> : null}
                          <Text className="internal-chat__contact-time">{latestMessage ? new Date(latestMessage.created_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : ""}</Text>
                        </HStack>
                      </Flex>
                      <Text className="internal-chat__contact-preview">{latestMessage ? messagePreviewText(latestMessage.content) : `${group.member_count} integrantes`}</Text>
                    </Box>
                  </Button>
                );
              })}
              <Flex className="internal-chat__contacts-heading" align="center" justify="space-between" px={4} py={2}>
                <Text fontSize="xs" fontWeight="bold" letterSpacing="0.08em" textTransform="uppercase" color="gray.500">
                  Contactos registrados
                </Text>
                <Badge variant="subtle">{chatUsers.length}</Badge>
              </Flex>
              {chatUsersError ? (
                <Text role="alert" color="red.300" fontSize="xs" px={4} py={2}>{chatUsersError}</Text>
              ) : null}
              {chatUsersLoading ? (
                <Text color="gray.500" fontSize="sm" px={4} py={5}>Cargando contactos...</Text>
              ) : null}
              {sortedChatUsers.map((user) => {
                const latestMessage = latestMessageFor(user.id);
                const contactName = user.nombre_completo || user.username;
                const unreadCount = unreadCounts.users[user.id] ?? 0;
                return (
                  <Button key={user.id} className={`internal-chat__contact${conversation === user.id ? " is-active" : ""}`} variant="ghost" onClick={() => selectConversation(user.id)} aria-pressed={conversation === user.id}>
                    <Box className="internal-chat__avatar">
                      <UserRound size={18} />
                      <span className={`internal-chat__presence${user.is_online ? " is-online" : ""}`} />
                    </Box>
                    <Box className="internal-chat__contact-copy">
                      <Flex justify="space-between" gap={2}>
                        <Text fontWeight="semibold" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">{contactName}</Text>
                        <HStack gap={1} flexShrink={0}>
                          {pinnedConversations.has(user.id) ? <Pin size={12} /> : null}
                          {unreadCount > 0 ? <Badge colorScheme="yellow" borderRadius="full">{unreadCount}</Badge> : null}
                          <Text className="internal-chat__contact-time">{latestMessage ? new Date(latestMessage.created_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : ""}</Text>
                        </HStack>
                      </Flex>
                      <Text className="internal-chat__contact-preview">{latestMessage ? messagePreviewText(latestMessage.content) : user.department || user.username}</Text>
                    </Box>
                  </Button>
                );
              })}
              {!chatUsersLoading && !chatUsersError && filteredUsers.length === 0 && !filteredGroups.length && !showGeneralGroup ? (
                <Text color="gray.500" fontSize="sm" px={4} py={5}>
                  {userSearch.trim() ? "No se encontraron contactos." : "No hay conversaciones en este filtro."}
                </Text>
              ) : null}
            </Box>
          </Box>
        )}

        <Flex className="internal-chat__main" direction="column" flex="1" minW={0} minH={0}>
          <Flex className="internal-chat__header" align="center" justify="space-between" gap={3}>
            <HStack gap={3} minW={0}>
              <Box className={`internal-chat__avatar${conversation === "group" || selectedGroup ? " internal-chat__avatar--group" : ""}`}>
                {conversation === "group" || selectedGroup ? <Users size={18} /> : <UserRound size={18} />}
                {selectedUser ? <span className={`internal-chat__presence${selectedUser.is_online ? " is-online" : ""}`} /> : null}
              </Box>
              <Box minW={0}>
                <Heading size="sm" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">{conversationTitle}</Heading>
                <Text className="internal-chat__status">
                  <span className={conversation === "group" || selectedUser?.is_online ? "is-online" : ""} />
                  {activeTypist
                    ? `${activeTypist} está escribiendo…`
                    : conversation === "group"
                      ? `${onlineUserCount} en línea`
                      : selectedGroup
                        ? `${selectedGroup.member_count} integrantes`
                        : selectedUser?.is_online ? "En línea" : "Desconectado"}
                </Text>
              </Box>
            </HStack>
            <HStack gap={1} flexShrink={0}>
              {selectedUser ? (
                <>
                  <Button
                    className="internal-chat__tool"
                    size="sm"
                    variant="ghost"
                    onClick={() => void startDirectCall()}
                    disabled={startingCall}
                    aria-label="Iniciar videollamada"
                    title="Iniciar videollamada"
                  >
                    {startingCall ? <Spinner size="xs" /> : <PhoneCall size={16} />}
                  </Button>
                  <Button
                    className="internal-chat__tool"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowContactProfile((visible) => !visible)}
                    aria-label="Ver ficha de contacto"
                    title="Ver ficha de contacto"
                    aria-expanded={showContactProfile}
                  >
                    <ContactRound size={16} />
                  </Button>
                </>
              ) : null}
              {selectedGroup?.is_admin ? (
                <Button
                  className="internal-chat__tool"
                  size="sm"
                  variant="ghost"
                  onClick={() => beginEditGroup(selectedGroup)}
                  aria-label="Administrar grupo"
                  title="Administrar grupo"
                >
                  <Pencil size={16} />
                </Button>
              ) : null}
              <Button className="internal-chat__tool" size="sm" variant="ghost" onClick={() => { setShowMessageSearch((open) => !open); setMessageSearch(""); setSearchResults([]); setSearchError(""); setSearchLoading(false); }} aria-label="Buscar mensajes" title="Buscar mensajes">
                <Search size={16} />
              </Button>
              <Button className="internal-chat__tool" size="sm" variant="ghost" onClick={() => void togglePin()} aria-label={pinnedConversations.has(conversation) ? "Desfijar conversación" : "Fijar conversación"} title={pinnedConversations.has(conversation) ? "Desfijar conversación" : "Fijar conversación"}>
                <Pin size={16} fill={pinnedConversations.has(conversation) ? "currentColor" : "none"} />
              </Button>
              <Box display={compact ? "block" : { base: "block", md: "none" }}>
                <select
                  className="internal-chat__select"
                  aria-label="Cambiar conversación"
                  value={conversation}
                  onChange={(event) => selectConversation(event.target.value)}
                >
                  <option value="group">Grupo general</option>
                  {chatGroups.map((group) => <option key={group.id} value={groupConversationKey(group.id)}>{group.name}</option>)}
                  {chatUsers.map((user) => <option key={user.id} value={user.id}>{user.nombre_completo || user.username}</option>)}
                </select>
              </Box>
            </HStack>
          </Flex>

          {showContactProfile && selectedUser ? (
            <Box className="internal-chat__profile-card">
              <Box className="internal-chat__profile-avatar">
                {selectedUser.photo_path ? (
                  <Image src={selectedUser.photo_path} alt="" className="internal-chat__profile-photo" />
                ) : <UserRound size={24} />}
              </Box>
              <Box minW={0}>
                <Text fontWeight="bold">{selectedUser.nombre_completo || selectedUser.username}</Text>
                <Text color="gray.500" fontSize="sm">@{selectedUser.username}</Text>
                <Text className="internal-chat__profile-details">
                  {[selectedUser.cargo, selectedUser.department].filter(Boolean).join(" · ") || "Sin cargo o departamento registrado"}
                </Text>
              </Box>
            </Box>
          ) : null}

          {showMessageSearch ? (
            <Flex className="internal-chat__message-search" align="center" gap={2}>
              <Search size={16} />
              <Input
                autoFocus
                aria-label="Buscar en la conversación"
                placeholder="Buscar mensajes..."
                value={messageSearch}
                onChange={(event) => { setMessageSearch(event.target.value); setSearchResults([]); setSearchError(""); setSearchLoading(false); }}
              />
              {searchLoading ? <Spinner size="sm" /> : null}
              <Button className="internal-chat__tool" size="sm" variant="ghost" aria-label="Cerrar búsqueda" onClick={() => { setShowMessageSearch(false); setSearchError(""); setSearchLoading(false); }}><X size={16} /></Button>
            </Flex>
          ) : null}

          <Box
            ref={messagesScrollRef}
            className="internal-chat__messages"
            flex="1"
            minH={0}
            overflowY="auto"
            onScroll={(event) => {
              const element = event.currentTarget;
              shouldStickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
            }}
          >
            {loading ? (
              <Flex justify="center" align="center" h="100%" minH="160px"><Spinner color="var(--soland-accent-text)" /></Flex>
            ) : searchError ? (
              <Text color="red.300" fontSize="sm" p={4}>{searchError}</Text>
            ) : visibleMessages.length === 0 ? (
              <Flex className="internal-chat__empty" direction="column" align="center" justify="center">
                <MessageSquareText size={28} />
                <Text mt={3} fontWeight="semibold">
                  {showMessageSearch && messageSearch.trim() ? "No se encontraron mensajes" : "Aún no hay mensajes"}
                </Text>
                <Text color="gray.500" fontSize="sm">
                  {showMessageSearch && messageSearch.trim() ? "Prueba con otra palabra." : "Envía el primero para iniciar la conversación."}
                </Text>
              </Flex>
            ) : (
              <VStack gap={2} align="stretch">
                {visibleMessages.map((message) => {
                  const isMine = message.sender_id === currentUser.id;
                  const messageAge = renderTime === null
                    ? Number.POSITIVE_INFINITY
                    : renderTime - parseChatDate(message.created_at).getTime();
                  const canEdit = isMine && !message.is_deleted && messageAge <= 15 * 60 * 1000;
                  const canDelete = isMine && !message.is_deleted && messageAge <= 60 * 60 * 1000;
                  const isSticker = chatStickerValues.has(message.content);
                  const sticker = chatStickers.find((item) => item.value === message.content);
                  const stickerLabel = sticker?.label;
                  const typeInfo = typeStyles[message.message_type ?? "info"] ?? typeStyles.info;
                  return (
                    <Flex key={message.id} justify={isMine ? "flex-end" : "flex-start"}>
                      <Box className={`internal-chat__bubble${isMine ? " internal-chat__bubble--mine" : ""}${isSticker ? " internal-chat__bubble--sticker" : ""}`} maxW={{ base: "90%", md: "78%" }}>
                        {!isMine && (conversation === "group" || selectedGroup) ? <Text className="internal-chat__sender">{message.sender_username || "Usuario"}</Text> : null}
                        {message.reply_to ? (
                          <Box className="internal-chat__reply-preview">
                            <Text fontSize="xs" fontWeight="semibold">{message.reply_to.sender_username || "Mensaje respondido"}</Text>
                            <Text className="internal-chat__clamp-2" fontSize="xs">{message.reply_to.content}</Text>
                          </Box>
                        ) : null}
                        {message.message_type && message.message_type !== "info" && !isSticker ? (
                          <Badge className="internal-chat__type" color={typeInfo.color} bg={typeInfo.bg}>{typeInfo.label}</Badge>
                        ) : null}
                        {isSticker ? (
                          sticker?.asset ? (
                            <Image
                              className="internal-chat__sticker-image"
                              src={`/stickers/${sticker.asset}`}
                              alt={stickerLabel || "Sticker"}
                            />
                          ) : (
                            <Text className="internal-chat__sticker" role="img" aria-label={stickerLabel || "Sticker"}>{message.content}</Text>
                          )
                        ) : (
                          message.content !== "Adjunto" || !message.attachments?.length
                            ? <Text className="internal-chat__message-text">{message.content}</Text>
                            : null
                        )}
                        {message.attachments?.length ? (
                          <VStack className="internal-chat__attachments" align="stretch" gap={2}>
                            {message.attachments.map((attachment) => (
                              attachment.content_type.startsWith("audio/") ? (
                                <audio
                                  key={attachment.id}
                                  className="internal-chat__audio-attachment"
                                  controls
                                  preload="metadata"
                                  src={attachment.url}
                                  aria-label={`Reproducir ${attachment.filename}`}
                                />
                              ) : attachment.content_type.startsWith("image/") ? (
                                <Link key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer" aria-label={`Abrir ${attachment.filename}`}>
                                  <Image src={attachment.url} alt={attachment.filename} className="internal-chat__image-attachment" />
                                </Link>
                              ) : (
                                <Link key={attachment.id} className="internal-chat__file-attachment" href={attachment.url} target="_blank" rel="noreferrer">
                                  <FileText size={16} />
                                  <Text className="internal-chat__file-name" fontSize="sm">{attachment.filename}</Text>
                                  <Text fontSize="xs" opacity={0.65}>{(attachment.file_size / 1024 / 1024).toFixed(1)} MB</Text>
                                </Link>
                              )
                            ))}
                          </VStack>
                        ) : null}
                        {message.reference_title && message.reference_url ? (
                          <Box className="internal-chat__reference">
                            <Text fontSize="xs" opacity={0.7}>Referencia compartida</Text>
                            <Link
                              href={message.reference_url}
                              target={message.reference_url.startsWith("https://") ? "_blank" : undefined}
                              rel={message.reference_url.startsWith("https://") ? "noreferrer" : undefined}
                            >
                              {message.reference_title}
                            </Link>
                          </Box>
                        ) : null}
                        <Flex className="internal-chat__bubble-actions" align="center" justify="flex-end" gap={1} flexWrap="wrap">
                          <Text className="internal-chat__time">
                            {parseChatDate(message.created_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                            {message.edited_at && !message.is_deleted ? " · editado" : ""}
                          </Text>
                          {isMine ? (
                            <Text className={`internal-chat__delivery internal-chat__delivery--${message.delivery_status ?? "sent"}`} aria-label={message.delivery_status === "read" ? "Leído" : message.delivery_status === "delivered" ? "Entregado" : "Enviado"}>
                              {message.delivery_status === "delivered" || message.delivery_status === "read" ? "✓✓" : "✓"}
                            </Text>
                          ) : null}
                          {!message.is_deleted ? (
                            <>
                              <Button className="internal-chat__reaction-action" size="xs" variant="ghost" title="Responder" aria-label="Responder al mensaje" onClick={() => setReplyTo(message)}>
                                <CornerUpLeft size={14} />
                              </Button>
                              {canCreateTasks ? (
                                <Button
                                  className="internal-chat__reaction-action"
                                  size="xs"
                                  variant="ghost"
                                  title="Crear tarea desde mensaje"
                                  aria-label="Crear tarea desde mensaje"
                                  disabled={taskPendingId === message.id}
                                  onClick={() => void createTaskFromMessage(message)}
                                >
                                  {taskPendingId === message.id ? <Spinner size="sm" /> : <ClipboardList size={14} />}
                                </Button>
                              ) : null}
                              {canEdit ? (
                                <Button
                                  className="internal-chat__reaction-action"
                                  size="xs"
                                  variant="ghost"
                                  title="Editar mensaje"
                                  aria-label="Editar mensaje"
                                  onClick={() => {
                                    setEditingMessage(message);
                                    setDraft(message.content);
                                    setReplyTo(null);
                                    setSelectedFiles([]);
                                  }}
                                >
                                  <Pencil size={13} />
                                </Button>
                              ) : null}
                              {canDelete ? (
                                <Button className="internal-chat__reaction-action" size="xs" variant="ghost" title="Eliminar mensaje" aria-label="Eliminar mensaje" onClick={() => void removeMessage(message)}>
                                  <Trash2 size={13} />
                                </Button>
                              ) : null}
                              {["👍", "❤️", "😂"].map((emoji) => (
                                <Button key={emoji} className="internal-chat__reaction-action" size="xs" variant="ghost" title={`Reaccionar ${emoji}`} aria-label={`Reaccionar ${emoji}`} onClick={() => void toggleReaction(message.id, emoji)}>
                                  {emoji}
                                </Button>
                              ))}
                            </>
                          ) : null}
                        </Flex>
                        {message.reactions?.length ? (
                          <HStack className="internal-chat__reactions" gap={1} flexWrap="wrap">
                            {message.reactions.map((reaction) => (
                              <Button
                                key={reaction.emoji}
                                className={`internal-chat__reaction${reaction.reacted_by_me ? " is-active" : ""}`}
                                size="xs"
                                variant="outline"
                                onClick={() => void toggleReaction(message.id, reaction.emoji)}
                                aria-label={`${reaction.emoji}, ${reaction.count} reacciones`}
                              >
                                {reaction.emoji} {reaction.count}
                              </Button>
                            ))}
                          </HStack>
                        ) : null}
                      </Box>
                    </Flex>
                  );
                })}
              </VStack>
            )}
          </Box>

          <Box className="internal-chat__composer">
            <Flex align="center" justify="space-between" gap={2} mb={2}>
              <HStack gap={1}>
                <Button className="internal-chat__tool" size="xs" variant="ghost" onClick={() => { setShowQuickReports((open) => !open); setShowQuickReplies(false); setShowStickers(false); }} aria-expanded={showQuickReports}>
                  <FileText size={14} /> Reportes
                </Button>
                <Button className="internal-chat__tool" size="xs" variant="ghost" onClick={() => { setShowQuickReplies((open) => !open); setShowQuickReports(false); setShowStickers(false); }} aria-expanded={showQuickReplies}>
                  <HelpCircle size={14} /> Respuestas
                </Button>
                <Button className="internal-chat__tool" size="xs" variant="ghost" onClick={() => { setShowStickers((open) => !open); setShowQuickReports(false); setShowQuickReplies(false); }} aria-expanded={showStickers}>
                  <Smile size={14} /> Stickers
                </Button>
              </HStack>
              {selectedReport ? <Badge className="internal-chat__attachment">{selectedReport.title}</Badge> : null}
              {editingMessage ? <Badge className="internal-chat__attachment">Editando mensaje</Badge> : null}
            </Flex>

            {editingMessage ? (
              <Flex className="internal-chat__reply-composer" align="center" justify="space-between" gap={2}>
                <Text fontSize="xs" fontWeight="semibold">Edita el mensaje (disponible durante 15 minutos).</Text>
                <Button className="internal-chat__tool" size="xs" variant="ghost" aria-label="Cancelar edición" onClick={() => { setEditingMessage(null); setDraft(""); }}><X size={14} /></Button>
              </Flex>
            ) : null}

            {replyTo ? (
              <Flex className="internal-chat__reply-composer" align="center" justify="space-between" gap={2}>
                <Box minW={0}>
                  <Text fontSize="xs" fontWeight="semibold">Respondiendo a {replyTo.sender_username || "un mensaje"}</Text>
                  <Text className="internal-chat__clamp-1" fontSize="xs" opacity={0.75}>{replyTo.content}</Text>
                </Box>
                <Button className="internal-chat__tool" size="xs" variant="ghost" aria-label="Cancelar respuesta" onClick={() => setReplyTo(null)}><X size={14} /></Button>
              </Flex>
            ) : null}

            {selectedFiles.length ? (
              <HStack className="internal-chat__selected-files" gap={2} flexWrap="wrap">
                {selectedFiles.map((file, index) => (
                  <Badge key={`${file.name}-${index}`} className="internal-chat__attachment" display="inline-flex" alignItems="center" gap={1}>
                    <Text className="internal-chat__selected-file-name" maxW="180px">{file.name}</Text>
                    <Button size="xs" variant="ghost" minW="auto" h="auto" p={0} disabled={recordingVoice} aria-label={`Quitar ${file.name}`} onClick={() => setSelectedFiles((previous) => previous.filter((_, fileIndex) => fileIndex !== index))}>
                      <X size={12} />
                    </Button>
                  </Badge>
                ))}
              </HStack>
            ) : null}

            {sendError ? <Text className="internal-chat__error" role="alert">{sendError}</Text> : null}
            {callSuccess ? <Text className="internal-chat__success" role="status">{callSuccess}</Text> : null}
            {taskSuccess ? (
              <Text className="internal-chat__success" role="status">
                {taskSuccess} <Link href="/dashboard/tareas">Abrir tareas</Link>
              </Text>
            ) : null}
            {recordingVoice ? <Text className="internal-chat__recording" role="status">Grabando nota de voz · {recordingSeconds}s (máximo 2 min)</Text> : null}

            {showStickers ? (
              <Box className="internal-chat__sticker-picker" role="group" aria-label="Elige un sticker para enviar">
                <Flex align="center" justify="space-between" mb={2}>
                  <Text fontSize="sm" fontWeight="bold">Stickers</Text>
                  <Text color="gray.500" fontSize="xs">Para el equipo</Text>
                </Flex>
                <Input
                  className="internal-chat__sticker-search"
                  size="sm"
                  value={stickerSearch}
                  onChange={(event) => setStickerSearch(event.target.value)}
                  placeholder="Buscar sticker"
                  aria-label="Buscar sticker"
                  mb={2}
                />
                <HStack className="internal-chat__sticker-categories" gap={1} mb={2}>
                  {stickerCategories.map((category) => (
                    <Button
                      key={category.id}
                      size="xs"
                      variant={stickerCategory === category.id ? "solid" : "ghost"}
                      colorPalette={stickerCategory === category.id ? "yellow" : undefined}
                      aria-pressed={stickerCategory === category.id}
                      onClick={() => setStickerCategory(category.id)}
                    >
                      {category.label}
                    </Button>
                  ))}
                </HStack>
                <Box className="internal-chat__sticker-grid">
                  {visibleStickers.map((sticker) => (
                    <Button
                      key={sticker.value}
                      className="internal-chat__sticker-option"
                      variant="ghost"
                      type="button"
                      aria-label={`Enviar sticker: ${sticker.label}`}
                      title={sticker.label}
                      disabled={sending}
                      onClick={() => void handleSend(sticker.value)}
                    >
                      {sticker.asset ? (
                        <Image
                          className="internal-chat__sticker-option-image"
                          src={`/stickers/${sticker.asset}`}
                          alt=""
                        />
                      ) : (
                        <span className="internal-chat__sticker-option-art" aria-hidden="true">{sticker.value}</span>
                      )}
                      <span className="internal-chat__sticker-option-label">{sticker.label}</span>
                    </Button>
                  ))}
                  {visibleStickers.length === 0 ? (
                    <Text className="internal-chat__sticker-empty" color="gray.500" fontSize="xs">
                      No se encontraron stickers.
                    </Text>
                  ) : null}
                </Box>
              </Box>
            ) : null}

            {showQuickReports ? (
              <HStack className="internal-chat__quick-options" gap={2} mb={2}>
                {quickReports.map((report) => (
                  <Button key={report.title} size="xs" variant={selectedReport?.title === report.title ? "solid" : "outline"} colorScheme="yellow" onClick={() => applyTemplate(report)} flexShrink={0}>
                    {report.title}
                  </Button>
                ))}
              </HStack>
            ) : null}
            {showQuickReplies ? (
              <HStack className="internal-chat__quick-options" gap={2} mb={2}>
                <Button size="xs" variant="outline" onClick={() => setDraft("Necesito información sobre este tema y me gustaría confirmar los detalles.")}>Pedir información</Button>
                <Button size="xs" variant="outline" onClick={() => setDraft("Actualización del equipo: revisar este punto y dejar evidencia clara para coordinación.")}>Actualizar</Button>
                <Button size="xs" variant="outline" onClick={() => setDraft("Adjunto el detalle del reporte para revisión del equipo y seguimiento.")}>Seguimiento</Button>
              </HStack>
            ) : null}

            <Flex className="internal-chat__input-row" align="center" gap={2}>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.webm,.ogg,.mp3,.m4a,audio/*"
                multiple
                display="none"
                aria-label="Adjuntar archivos"
                onChange={(event) => {
                  addFiles(Array.from(event.target.files ?? []));
                  event.target.value = "";
                }}
              />
              <Button
                className={`internal-chat__tool${recordingVoice ? " is-recording" : ""}`}
                onClick={() => recordingVoice ? stopVoiceRecording() : void startVoiceRecording()}
                disabled={sending || Boolean(editingMessage)}
                aria-label={recordingVoice ? "Detener grabación" : "Grabar nota de voz"}
                title={recordingVoice ? "Detener grabación" : "Grabar nota de voz"}
              >
                {recordingVoice ? <Square size={16} /> : <Mic size={17} />}
              </Button>
              <Button className="internal-chat__tool" onClick={() => fileInputRef.current?.click()} disabled={sending || recordingVoice || Boolean(editingMessage)} aria-label="Adjuntar archivos" title="Adjuntar imágenes, audio o PDF">
                <Paperclip size={17} />
              </Button>
              <select className="internal-chat__type-select" aria-label="Tipo de mensaje" value={messageType} onChange={(event) => setMessageType(event.target.value)}>
                <option value="info">Info</option>
                <option value="question">Pregunta</option>
                <option value="report">Reporte</option>
                <option value="update">Actualización</option>
                <option value="alert">Alerta</option>
              </select>
              <Input
                className="internal-chat__input"
                aria-label="Escribe un mensaje"
                placeholder="Escribe un mensaje..."
                value={draft}
                onChange={(event) => handleDraftChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void handleSend();
                  }
                }}
              />
              <Button className="internal-chat__send" onClick={() => void handleSend()} loading={sending} disabled={recordingVoice || (!draft.trim() && selectedFiles.length === 0)} aria-label={editingMessage ? "Guardar cambios" : "Enviar mensaje"} title={editingMessage ? "Guardar cambios" : "Enviar mensaje"}>
                {editingMessage ? <Check size={18} /> : <SendHorizonal size={18} />}
              </Button>
            </Flex>
          </Box>
        </Flex>
      </Flex>
    </Box>
  );
}
