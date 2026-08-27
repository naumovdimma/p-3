import { http } from './http-client';

export interface NotificationItem {
  id: number;
  user_id: number;
  type: 'task_assigned' | 'chat_message' | string;
  title: string;
  body: string | null;
  link: string | null;
  entity_type: string | null;
  entity_id: number | null;
  is_read: boolean;
  created_at: string;
}

interface ListResponse {
  items: NotificationItem[];
  unread_count: number;
}

export const notificationsApi = {
  list(unreadOnly = false, limit = 20) {
    return http.get<ListResponse>('/notifications', { unread_only: unreadOnly ? 1 : undefined, limit });
  },
  markRead(id: number) {
    return http.post<{ success: boolean }>(`/notifications/${id}/read`);
  },
  markAllRead() {
    return http.post<{ success: boolean }>('/notifications/read-all');
  },
  remove(id: number) {
    return http.delete<{ success: boolean }>(`/notifications/${id}`);
  },
  clearAll() {
    return http.delete<{ success: boolean }>('/notifications');
  },
};
