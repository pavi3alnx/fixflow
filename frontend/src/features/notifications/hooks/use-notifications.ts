import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/auth-context';
import { notificationsApi } from '../api/notifications-api';
export function useUnreadCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: ({ signal }) => notificationsApi.count(signal),
    enabled: user?.role === 'REPORTER',
  });
}
