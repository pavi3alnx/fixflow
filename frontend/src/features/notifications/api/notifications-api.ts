import { api } from '../../../services/api-client';
import type { Page } from '../../requests/types';
export interface Notification {
  id: number;
  requestId: number | null;
  eventType: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  requestAccessible: boolean;
}
export const notificationsApi = {
  list: async (page: number, unread: boolean, signal?: AbortSignal) =>
    (
      await api.get<Page<Notification>>('/api/notifications', {
        params: { page, size: 20, unread },
        signal,
      })
    ).data,
  count: async (signal?: AbortSignal) =>
    (
      await api.get<{ unreadCount: number }>(
        '/api/notifications/unread-count',
        { signal },
      )
    ).data,
  read: async (id?: number) => {
    await api.patch(
      id === undefined
        ? '/api/notifications/read-all'
        : `/api/notifications/${id}/read`,
    );
  },
};
