/**
 * Real backend API for chat (Yii2 REST).
 * Mirrors the shape of src/services/chat-data.ts so that UI can be migrated
 * incrementally. Uses centralized `http` client (auth token attached automatically).
 */
import { http } from './http-client';

export type ConversationKind = 'direct' | 'group';

export interface ApiAttachment {
  id: number;
  message_id: number | null;
  uploaded_by: number;
  name: string;
  size: number;
  mime: string | null;
  path: string;
  url: string; // resolvable from web root
  created_at: string;
}

export interface ApiMessage {
  id: number;
  conversation_id: number;
  author_id: number;
  text: string | null;
  created_at: string;
  edited_at?: string | null;
  attachments: ApiAttachment[];
  deleted_at?: string | null;
}

export interface ApiParticipant {
  user_id: number;
  role: 'owner' | 'member';
  name: string;
  primary_role: string | null;
  last_read_message_id: number | null;
}

export interface ApiConversation {
  id: number;
  kind: ConversationKind;
  title: string | null;
  subtitle: string | null;
  project_id: number | null;
  created_by: number | null;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  unread: number;
  participants: ApiParticipant[];
  lastMessage: ApiMessage | null;
}

// ── Conversations ──

export function apiListConversations() {
  return http.get<ApiConversation[]>('/chat/conversations');
}

export function apiGetConversation(id: number) {
  return http.get<ApiConversation>(`/chat/conversations/${id}`);
}

export function apiCreateConversation(payload: {
  kind: ConversationKind;
  title?: string | null;
  subtitle?: string | null;
  project_id?: number | null;
  participant_ids: number[];
}) {
  return http.post<ApiConversation>('/chat/conversations', payload);
}

export function apiUpdateConversation(
  id: number,
  payload: { title?: string | null; subtitle?: string | null; add_user_ids?: number[]; remove_user_ids?: number[] },
) {
  return http.patch<ApiConversation>(`/chat/conversations/${id}`, payload);
}

export function apiMarkRead(id: number, lastMessageId?: number) {
  return http.post<{ ok: true; last_read_message_id: number }>(
    `/chat/conversations/${id}/read`,
    lastMessageId ? { last_message_id: lastMessageId } : {},
  );
}

export function apiLeaveOrDeleteConversation(id: number) {
  return http.delete<void>(`/chat/conversations/${id}`);
}

// ── Messages ──

export function apiListMessages(
  conversationId: number,
  opts: { before?: number; after?: number; limit?: number } = {},
) {
  return http.get<ApiMessage[]>(`/chat/conversations/${conversationId}/messages`, {
    before: opts.before,
    after: opts.after,
    limit: opts.limit,
  });
}

export function apiSendMessage(
  conversationId: number,
  payload: { text?: string; attachment_ids?: number[] },
) {
  return http.post<ApiMessage>(`/chat/conversations/${conversationId}/messages`, payload);
}

export function apiDeleteMessage(messageId: number) {
  return http.delete<void>(`/chat/messages/${messageId}`);
}

// ── Attachments ──

/** Upload one file, returns the attachment record. Then pass its id into apiSendMessage. */
export function apiUploadAttachment(file: File) {
  const fd = new FormData();
  fd.append('file', file);
  return http.upload<ApiAttachment>('/chat/attachments', fd);
}
