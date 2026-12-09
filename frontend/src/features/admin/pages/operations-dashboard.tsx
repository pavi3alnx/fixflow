import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner, EmptyState } from '../../../components/ui/feedback';
import { useAuth } from '../../auth/hooks/auth-context';
import { requestsApi } from '../../requests/api/requests-api';
import {
  PageHeading,
  QueryError,
  RequestCard,
} from '../../requests/components/request-ui';
import { AnalyticsDashboard } from '../../analytics/components/analytics-dashboard';
import { notificationsApi } from '../../notifications/api/notifications-api';
import { NotificationList } from '../../notifications/components/notification-list';
import { WorkloadPanel } from '../../technician/components/workload-panel';
import { adminApi } from '../api/admin-api';
export function OperationsDashboard({
  role,
}: {
  role: 'admin' | 'technician';
}) {
  const { user } = useAuth();
  const recent = useQuery({
    queryKey: ['requests', 'operations-recent', role],
    queryFn: ({ signal }) =>
      requestsApi.list({ page: 0, size: 5, sort: 'updatedAt,desc' }, signal),
  });
  const updates = useQuery({
    queryKey: ['notifications', 'operations-recent', role],
    queryFn: ({ signal }) => notificationsApi.list(0, false, signal),
  });
  return (
    <>
      <PageHeading
        title={`Welcome, ${user?.fullName.split(' ')[0] ?? 'Colleague'}`}
        description={
          role === 'admin'
            ? 'Campus Maintenance Control Center · review requests and coordinate facilities operations.'
            : 'Field Operations Queue · accept assigned work and keep maintenance moving.'
        }
      >
        <Button asChild>
          <Link
            to={
              role === 'admin' ? '/admin/verification' : '/technician/assigned'
            }
          >
            {role === 'admin'
              ? 'Open Verification Queue'
              : 'Open Assigned Work'}
          </Link>
        </Button>
      </PageHeading>
      <AnalyticsDashboard />
      <div className="reporter-columns">
        <section>
          <div className="section-heading">
            <h2>Recent Maintenance Requests</h2>
            <Link to={`/${role}/requests`}>All requests</Link>
          </div>
          {recent.isPending ? (
            <Spinner label="Loading recent work" />
          ) : recent.isError ? (
            <QueryError
              error={recent.error}
              retry={() => void recent.refetch()}
            />
          ) : recent.data.content.length ? (
            <div className="request-stack">
              {recent.data.content.map((request) => (
                <RequestCard
                  key={request.id}
                  request={request}
                  base={`/${role}`}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="No requests to show">
              New requests and assignments will appear here.
            </EmptyState>
          )}
        </section>
        <div className="request-stack">
          {role === 'technician' ? <WorkloadPanel /> : <DashboardTechnicians />}
          <Card className="notification-panel">
            <div className="section-heading">
              <h2>Recent Updates</h2>
              <Link to={`/${role}/notifications`}>All notifications</Link>
            </div>
            {updates.isPending ? (
              <Spinner label="Loading updates" />
            ) : updates.isError ? (
              <QueryError
                error={updates.error}
                retry={() => void updates.refetch()}
              />
            ) : (
              <NotificationList items={updates.data.content.slice(0, 3)} />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
function DashboardTechnicians() {
  const query = useQuery({
    queryKey: ['operations', 'dashboard-technicians'],
    queryFn: ({ signal }) =>
      adminApi.accounts(
        'technicians',
        { page: 0, size: 3, enabled: true },
        signal,
      ),
  });
  return (
    <Card className="detail-panel">
      <h2>Technician Workloads</h2>
      <p className="hint">
        First three enabled technician accounts. Open the directory to inspect
        all accounts.
      </p>
      {query.isPending ? (
        <Spinner />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        query.data.content.map((account) => (
          <div key={account.id}>
            <Link to={`/admin/technicians/${account.id}`}>
              {account.fullName}
            </Link>
            <WorkloadPanel technicianId={account.id} />
          </div>
        ))
      )}
      <Link to="/admin/technicians">Technician directory</Link>
    </Card>
  );
}
