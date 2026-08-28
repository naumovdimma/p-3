/**
 * Chat data layer — backed by the real API (`/api/chat/*`).
 *
 * Public API kept compatible with the previous mock module so that UI
 * components don't need to change much. The main differences:
 *  - All read/write functions are now async and hit the network.
 *  - IDs are numeric (matches DB primary keys).
 *  - A small in-memory cache + subscriber pattern is used so that
 *    components can `subscribeChat()` and re-render after mutations
 *    or polling refreshes.
 *
 * Polling is owned by the page (`Chat.tsx`); this module exposes the
 * `refreshConversations` / `refreshMessages` helpers it calls.
 */

import {
  apiCreateConversation,
  apiListConversations,
  apiListMessages,
  apiMarkRead,
  apiSendMessage,
  apiUpdateConversation,
  apiUploadAttachment,
  type ApiConversation,
  type ApiMessage,
  type ApiAttachment,
  type ApiParticipant,
  type ConversationKind,
} from './chat-api';
import { getUsers, type SystemUser } from './auth';
import { ROLE_LABELS, type UserRole } from '@/contexts/RoleContext';
import { getStoredUser } from './auth';
import { resolveBackendAssetUrl } from './asset-url';

// ── Public types (kept compatible) ──

export type { ConversationKind };

export interface ChatUser {
  id: number;
  name: string;
  role: string;
  online?: boolean;
}

export interface ChatAttachment {
  id: number;
  name: string;
  size: number;
  mime: string;
  url?: string;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  authorId: number;
  text: string;
  attachments: ChatAttachment[];
  createdAt: string;
}

export interface Conversation {
  id: number;
  kind: ConversationKind;
  title: string;
  subtitle?: string;
  participantIds: number[];
  ownerId?: number;
  projectId?: number | null;
  lastMessage?: ChatMessage;
  unread: number;
  createdAt: string;
}

// ── Current user ──

/**
 * Numeric id of the logged-in user (resolved from AuthContext on app start).
 * Falls back to 0 when no user is loaded — `isMine()` checks will simply
 * return false in that case.
 */
export let CURRENT_USER_ID: number = (() => {
  const u = getStoredUser();
  return u?.id ?? 0;
})();

export function setCurrentUserId(id: number): void {
  CURRENT_USER_ID = id;
}

// ── In-memory cache ──

const conversationsCache = new Map<number, Conversation>();
let conversationsOrder: number[] = [];
const messagesCache = new Map<number, ChatMessage[]>();
const usersCache = new Map<number, ChatUser>();
let usersLoaded = false;

// ── Subscribers ──

type Listener = () => void;
const listeners = new Set<Listener>();
function emit() {
  listeners.forEach((l) => l());
}
export function subscribeChat(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

// ── Mappers ──

function mapAttachment(a: ApiAttachment): ChatAttachment {
  return {
    id: a.id,
    name: a.name,
    size: a.size,
    mime: a.mime || 'application/octet-stream',
    url: resolveBackendAssetUrl(a.url || a.path),
  };
}

function mapMessage(m: ApiMessage): ChatMessage {
  return {
    id: m.id,
    conversationId: m.conversation_id,
    authorId: m.author_id,
    text: m.text ?? '',
    attachments: (m.attachments || []).map(mapAttachment),
    createdAt: m.created_at,
  };
}

function deriveTitle(c: ApiConversation): string {
  if (c.title && c.title.trim()) return c.title;
  if (c.kind === 'direct') {
    const other = c.participants.find((p) => p.user_id !== CURRENT_USER_ID);
    if (other) return other.name;
  }
  return c.kind === 'group' ? 'Группа' : 'Диалог';
}

function deriveSubtitle(c: ApiConversation): string | undefined {
  if (c.subtitle && c.subtitle.trim()) return c.subtitle;
  if (c.kind === 'direct') {
    const other = c.participants.find((p) => p.user_id !== CURRENT_USER_ID);
    const role = other?.primary_role;
    if (!role) return undefined;
    return ROLE_LABELS[role as UserRole] ?? role;
  }
  return undefined;
}

function mapConversation(c: ApiConversation): Conversation {
  // Side-effect: populate user cache from participants
  for (const p of c.participants) cacheParticipant(p);

  return {
    id: c.id,
    kind: c.kind,
    title: deriveTitle(c),
    subtitle: deriveSubtitle(c),
    participantIds: c.participants.map((p) => p.user_id),
    projectId: c.project_id,
    lastMessage: c.lastMessage && !c.lastMessage.deleted_at ? mapMessage(c.lastMessage) : undefined,
    ownerId: c.participants.find((p) => p.role === 'owner')?.user_id,
    unread: c.unread,
    createdAt: c.created_at,
  };
}

function cacheParticipant(p: ApiParticipant): void {
  if (!usersCache.has(p.user_id)) {
    usersCache.set(p.user_id, {
      id: p.user_id,
      name: p.name,
      role: p.primary_role || '',
    });
  }
}

// ── Reads (sync getters from cache) ──

export function listConversations(): Conversation[] {
  return conversationsOrder
    .map((id) => conversationsCache.get(id))
    .filter((c): c is Conversation => Boolean(c));
}

export function getConversation(id: number | string): Conversation | undefined {
  const numId = typeof id === 'string' ? Number(id) : id;
  return conversationsCache.get(numId);
}

export function listMessages(conversationId: number | string): ChatMessage[] {
  const numId = typeof conversationId === 'string' ? Number(conversationId) : conversationId;
  return messagesCache.get(numId) || [];
}

export function getUser(id: number | string): ChatUser | undefined {
  const numId = typeof id === 'string' ? Number(id) : id;
  return usersCache.get(numId);
}

export function listUsers(): ChatUser[] {
  return Array.from(usersCache.values()).filter((u) => u.id !== CURRENT_USER_ID);
}

export function totalUnread(): number {
  return listConversations().reduce((sum, c) => sum + c.unread, 0);
}

export function listAttachments(
  conversationId: number | string,
): Array<ChatAttachment & { messageId: number; createdAt: string; authorId: number }> {
  const msgs = listMessages(conversationId);
  const out: Array<ChatAttachment & { messageId: number; createdAt: string; authorId: number }> = [];
  for (const m of msgs) {
    for (const a of m.attachments) {
      out.push({ ...a, messageId: m.id, createdAt: m.createdAt, authorId: m.authorId });
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ── Async: refresh / mutations ──

/** Reload the user directory once (used to populate the New chat dialog). */
export async function ensureUsersLoaded(): Promise<ChatUser[]> {
  if (usersLoaded) return Array.from(usersCache.values());
  try {
    const list = await getUsers();
    list.forEach((u: SystemUser) => {
      usersCache.set(u.id, { id: u.id, name: u.name || u.username, role: u.role || '' });
    });
    usersLoaded = true;
  } catch (e) {
    console.warn('[chat] failed to load users', e);
  }
  return Array.from(usersCache.values());
}

export async function refreshConversations(): Promise<void> {
  const list = await apiListConversations();
  conversationsCache.clear();
  conversationsOrder = [];
  for (const c of list) {
    const mapped = mapConversation(c);
    conversationsCache.set(mapped.id, mapped);
    conversationsOrder.push(mapped.id);
  }
  emit();
}

/**
 * Reload messages for a conversation.
 * If `incremental` is true, only fetches messages newer than the latest cached one.
 */
export async function refreshMessages(
  conversationId: number,
  opts: { incremental?: boolean } = {},
): Promise<void> {
  const cached = messagesCache.get(conversationId) || [];
  const lastId = cached.length ? cached[cached.length - 1].id : undefined;

  const fetched = opts.incremental && lastId
    ? await apiListMessages(conversationId, { after: lastId, limit: 100 })
    : await apiListMessages(conversationId, { limit: 100 });

  if (opts.incremental && lastId) {
    if (fetched.length === 0) return;
    const merged = [...cached, ...fetched.map(mapMessage)];
    messagesCache.set(conversationId, merged);
  } else {
    messagesCache.set(conversationId, fetched.map(mapMessage));
  }
  emit();
}

export async function markRead(conversationId: number | string): Promise<void> {
  const numId = typeof conversationId === 'string' ? Number(conversationId) : conversationId;
  const conv = conversationsCache.get(numId);
  if (!conv || conv.unread === 0) return;
  try {
    await apiMarkRead(numId);
    conv.unread = 0;
    emit();
  } catch (e) {
    console.warn('[chat] markRead failed', e);
  }
}

export async function sendMessage(
  conversationId: number | string,
  text: string,
  attachments: ChatAttachment[] = [],
): Promise<ChatMessage> {
  const numId = typeof conversationId === 'string' ? Number(conversationId) : conversationId;
  const sent = await apiSendMessage(numId, {
    text: text || undefined,
    attachment_ids: attachments.map((a) => a.id),
  });
  const mapped = mapMessage(sent);
  const cached = messagesCache.get(numId) || [];
  messagesCache.set(numId, [...cached, mapped]);
  const conv = conversationsCache.get(numId);
  if (conv) {
    conv.lastMessage = mapped;
    // Move to top
    conversationsOrder = [numId, ...conversationsOrder.filter((id) => id !== numId)];
  }
  emit();
  return mapped;
}

/**
 * Upload a single file as a chat attachment (not yet linked to a message).
 * Pass the returned record into `sendMessage(..., [attachment])`.
 */
export async function uploadAttachment(file: File): Promise<ChatAttachment> {
  const att = await apiUploadAttachment(file);
  return mapAttachment(att);
}

export async function createDirectConversation(userId: number | string): Promise<Conversation> {
  const numId = typeof userId === 'string' ? Number(userId) : userId;
  const created = await apiCreateConversation({
    kind: 'direct',
    participant_ids: [numId],
  });
  const mapped = mapConversation(created);
  conversationsCache.set(mapped.id, mapped);
  if (!conversationsOrder.includes(mapped.id)) {
    conversationsOrder = [mapped.id, ...conversationsOrder];
  }
  emit();
  return mapped;
}

export async function createGroupConversation(
  title: string,
  participantIds: Array<number | string>,
): Promise<Conversation> {
  const ids = participantIds.map((id) => (typeof id === 'string' ? Number(id) : id));
  const created = await apiCreateConversation({
    kind: 'group',
    title,
    participant_ids: ids,
  });
  const mapped = mapConversation(created);
  conversationsCache.set(mapped.id, mapped);
  conversationsOrder = [mapped.id, ...conversationsOrder.filter((id) => id !== mapped.id)];
  emit();
  return mapped;
}

export async function removeParticipant(
  conversationId: number | string,
  userId: number | string,
): Promise<void> {
  const cid = typeof conversationId === 'string' ? Number(conversationId) : conversationId;
  const uid = typeof userId === 'string' ? Number(userId) : userId;
  const updated = await apiUpdateConversation(cid, { remove_user_ids: [uid] });
  const mapped = mapConversation(updated);
  conversationsCache.set(mapped.id, mapped);
  emit();
}

export async function addParticipant(
  conversationId: number | string,
  userId: number | string,
): Promise<void> {
  const cid = typeof conversationId === 'string' ? Number(conversationId) : conversationId;
  const uid = typeof userId === 'string' ? Number(userId) : userId;
  const updated = await apiUpdateConversation(cid, { add_user_ids: [uid] });
  const mapped = mapConversation(updated);
  conversationsCache.set(mapped.id, mapped);
  emit();
}
