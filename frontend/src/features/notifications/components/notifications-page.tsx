import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import {
  PageHeading,
  Pagination,
  QueryError,
} from '../../requests/components/request-ui';
import { notificationsApi } from '../api/notifications-api';
import { useUnreadCount } from '../hooks/use-notifications';
import { NotificationList } from './notification-list';
export function NotificationsPage() {
  const [page, setPage] = useState(0);
  const [unread, setUnread] = useState(false);
  const cache = useQueryClient();
  const count = useUnreadCount();
  const query = useQuery({
    queryKey: ['notifications', 'list', page, unread],
    queryFn: ({ signal }) => notificationsApi.list(page, unread, signal),
  });
  const readAll = useMutation({
    mutationFn: () => notificationsApi.read(),
    onSuccess: async () => {
      setPage(0);
      await cache.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  return (
    <>
      <PageHeading
        title="Notification Center"
        description="Updates on your requests, shared comments and completed repairs."
      >
        <Button
          variant="outline"
          disabled={readAll.isPending || !count.data?.unreadCount}
          onClick={() => readAll.mutate()}
        >
          Mark all as read
        </Button>
      </PageHeading>
      <div className="reporter-actions filter-tabs">
        <Button
          variant={!unread ? 'primary' : 'outline'}
          aria-pressed={!unread}
          onClick={() => {
            setUnread(false);
            setPage(0);
          }}
        >
          All notifications
        </Button>
        <Button
          variant={unread ? 'primary' : 'outline'}
          aria-pressed={unread}
          onClick={() => {
            setUnread(true);
            setPage(0);
          }}
        >
          Unread{count.data ? ` (${count.data.unreadCount})` : ''}
        </Button>
      </div>
      {readAll.isError && <QueryError error={readAll.error} />}
      {query.isPending ? (
        <Spinner label="Loading notifications" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <Card className="notification-panel">
          <NotificationList items={query.data.content} />
          <Pagination {...query.data} onChange={setPage} />
        </Card>
      )}
    </>
  );
}
