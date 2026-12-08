import { Link } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner, EmptyState } from '../../../components/ui/feedback';
import { useAuth } from '../../auth/hooks/auth-context';
import { requestsApi } from '../../requests/api/requests-api';
import {
  PageHeading,
  QueryError,
  readable,
  RequestCard,
} from '../../requests/components/request-ui';
import { statuses } from '../../requests/types';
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
  const wanted =
    role === 'admin' ? statuses : ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];
  const counts = useQueries({
    queries: wanted.map((status) => ({
      queryKey: ['requests', 'count', role, status],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        requestsApi.list({ status, size: 1 }, signal),
    })),
  });
  const updates = useQuery({
    queryKey: ['notifications', 'operations-recent', role],
    queryFn: ({ signal }) => notificationsApi.list(0, false, signal),
  });
  const attention = new Set(
    role === 'admin'
      ? ['OPEN', 'VERIFIED', 'REOPENED', 'RESOLVED', 'CONFIRMED']
      : [],
  );
  const countCard = (status: string, index: number) => (
    <Link
      className={`card summary-card ${attention.has(status) ? 'needs-confirmation' : ''}`}
      key={status}
      to={`/${role}/requests?status=${status}`}
    >
      <span>{readable(status)}</span>
      <strong>
        {counts[index].isSuccess
          ? counts[index].data?.totalElements
          : counts[index].isError
            ? 'Unavailable'
            : '—'}
      </strong>
      <small>
        {status === 'OPEN'
          ? 'Awaiting verification'
          : status === 'RESOLVED'
            ? 'Awaiting reporter confirmation'
            : status === 'CONFIRMED'
              ? 'Awaiting administrative closure'
              : status === 'VERIFIED'
                ? 'Awaiting assignment'
                : status === 'REOPENED'
                  ? 'Awaiting review'
                  : ['CLOSED', 'REJECTED'].includes(status)
                    ? 'Historical requests'
                    : 'View queue'}
      </small>
    </Link>
  );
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
      <h2 className="operations-count-heading">
        Request totals and current work
      </h2>
      <section className="summary-grid" aria-label="Operations counts">
        <Card className="summary-card">
          <span>
            {role === 'admin' ? 'Total requests' : 'Current assignments'}
          </span>
          <strong>
            {recent.isSuccess
              ? recent.data.totalElements
              : recent.isError
                ? 'Unavailable'
                : '—'}
          </strong>
          <small>
            {role === 'admin'
              ? 'All submitted requests'
              : 'Assigned to you now'}
          </small>
        </Card>
        {wanted.map(
          (status, index) => !attention.has(status) && countCard(status, index),
        )}
      </section>
      {role === 'admin' && (
        <section
          className="operations-attention"
          aria-label="Queues requiring attention"
        >
          <div className="section-heading">
            <h2>Queues requiring attention</h2>
          </div>
          <div className="summary-grid">
            {wanted.map(
              (status, index) =>
                attention.has(status) && countCard(status, index),
            )}
          </div>
        </section>
      )}
      {counts.some((q) => q.isError) && (
        <QueryError
          error={new Error('Some operational counts are unavailable.')}
          retry={() => counts.forEach((q) => void q.refetch())}
        />
      )}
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
