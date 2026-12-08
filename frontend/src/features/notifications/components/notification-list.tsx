import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/feedback';
import {
  dateTime,
  QueryError,
  readable,
} from '../../requests/components/request-ui';
import { notificationsApi, type Notification } from '../api/notifications-api';
import { useAuth } from '../../auth/hooks/auth-context';
import { roleHomes } from '../../../routes/paths';
export function NotificationList({ items }: { items: Notification[] }) {
  const { user } = useAuth();
  const cache = useQueryClient();
  const read = useMutation({
    mutationFn: (id: number) => notificationsApi.read(id),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['notifications'] }),
  });
  if (!items.length)
    return (
      <EmptyState title="You're all caught up">
        New maintenance updates will appear here.
      </EmptyState>
    );
  return (
    <>
      <div className="notification-list">
        {items.map((item) => (
          <article
            key={item.id}
            className={`notification-item ${!item.readAt ? 'is-unread' : ''}`}
          >
            <div>
              <span className="eyebrow">
                {!item.readAt ? 'Unread · ' : 'Read · '}
                {readable(item.eventType)}
              </span>
              <h3>{item.title}</h3>
              <p>{item.message}</p>
              <small>{dateTime(item.createdAt)}</small>
              {item.requestAccessible && item.requestId !== null && (
                <Link
                  className="notification-request"
                  to={`${user ? roleHomes[user.role] : '/reporter'}/requests/${item.requestId}`}
                >
                  View request #{item.requestId}
                </Link>
              )}
            </div>
            {!item.readAt && (
              <Button
                variant="outline"
                disabled={read.isPending}
                onClick={() => read.mutate(item.id)}
              >
                Mark read
              </Button>
            )}
          </article>
        ))}
      </div>
      {read.isError && <QueryError error={read.error} />}
    </>
  );
}
