import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import { useAuth } from '../../auth/hooks/auth-context';
import { useRequests } from '../../requests/hooks/use-requests';
import { AnalyticsDashboard } from '../../analytics/components/analytics-dashboard';
import {
  PageHeading,
  QueryError,
  RequestCard,
} from '../../requests/components/request-ui';
import { notificationsApi } from '../../notifications/api/notifications-api';
import { NotificationList } from '../../notifications/components/notification-list';
export function DashboardPage() {
  const { user } = useAuth();
  const recent = useRequests({ page: 0, size: 5, sort: 'updatedAt,desc' });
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
      <AnalyticsDashboard />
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
