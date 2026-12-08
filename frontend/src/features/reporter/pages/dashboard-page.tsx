import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import { useAuth } from '../../auth/hooks/auth-context';
import { requestsApi } from '../../requests/api/requests-api';
import { useRequests } from '../../requests/hooks/use-requests';
import { statuses } from '../../requests/types';
import {
  PageHeading,
  QueryError,
  readable,
  RequestCard,
} from '../../requests/components/request-ui';
import { notificationsApi } from '../../notifications/api/notifications-api';
import { NotificationList } from '../../notifications/components/notification-list';
export function DashboardPage() {
  const { user } = useAuth();
  const recent = useRequests({ page: 0, size: 5, sort: 'updatedAt,desc' });
  const counts = useQueries({
    queries: statuses.map((status) => ({
      queryKey: ['requests', 'count', status],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        requestsApi.list({ status, size: 1 }, signal),
    })),
  });
  const updates = useQuery({
    queryKey: ['notifications', 'recent'],
    queryFn: ({ signal }) => notificationsApi.list(0, false, signal),
  });
  return (
    <>
      <PageHeading
        title={`Welcome, ${user?.fullName.split(' ')[0] ?? 'Reporter'}`}
        description="Track your campus maintenance requests and review completed repairs."
      >
        <Button asChild>
          <Link to="/reporter/requests/new">
            <Plus size={18} />
            Report an Issue
          </Link>
        </Button>
      </PageHeading>
      <section className="summary-grid" aria-label="Request counts">
        <Card className="summary-card">
          <span>Total requests</span>
          <strong>
            {recent.isPending
              ? '—'
              : recent.isError
                ? 'Unavailable'
                : recent.data.totalElements}
          </strong>
          <small>Submitted by you</small>
        </Card>
        {statuses.map((status, index) => (
          <Link
            key={status}
            to={`/reporter/requests?status=${status}`}
            className={`card summary-card ${status === 'RESOLVED' ? 'needs-confirmation' : ''}`}
          >
            <span>{readable(status)}</span>
            <strong>
              {counts[index].isPending
                ? '—'
                : counts[index].isError
                  ? 'Unavailable'
                  : counts[index].data?.totalElements}
            </strong>
            <small>
              {status === 'RESOLVED' ? 'Awaiting your review' : 'View requests'}
            </small>
          </Link>
        ))}
      </section>
      {counts.some((q) => q.isError) && (
        <QueryError
          error={new Error('Some status counts could not be loaded.')}
          retry={() =>
            counts.forEach((q) => {
              if (q.isError) void q.refetch();
            })
          }
        />
      )}
      <div className="reporter-columns">
        <section>
          <div className="section-heading">
            <h2>Recent Maintenance Requests</h2>
            <Link to="/reporter/requests">View all requests</Link>
          </div>
          {recent.isPending ? (
            <Spinner label="Loading recent requests" />
          ) : recent.isError ? (
            <QueryError
              error={recent.error}
              retry={() => void recent.refetch()}
            />
          ) : recent.data.content.length ? (
            <div className="request-stack">
              {recent.data.content.map((request) => (
                <RequestCard key={request.id} request={request} />
              ))}
            </div>
          ) : (
            <EmptyState title="Your first report starts here">
              Report a campus issue and follow its progress from this workspace.
            </EmptyState>
          )}
        </section>
        <section>
          <div className="section-heading">
            <h2>Recent Updates</h2>
            <Link to="/reporter/notifications">All notifications</Link>
          </div>
          <Card className="notification-panel">
            {updates.isPending ? (
              <Spinner label="Loading recent updates" />
            ) : updates.isError ? (
              <QueryError
                error={updates.error}
                retry={() => void updates.refetch()}
              />
            ) : (
              <NotificationList items={updates.data.content.slice(0, 3)} />
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
