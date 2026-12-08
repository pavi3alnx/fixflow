import { useQuery } from '@tanstack/react-query';
import { technicianApi } from '../api/technician-api';
import { adminApi } from '../../admin/api/admin-api';
import { Card, Spinner } from '../../../components/ui/feedback';
import { QueryError, readable } from '../../requests/components/request-ui';
export function WorkloadPanel({ technicianId }: { technicianId?: number }) {
  const query = useQuery({
    queryKey: ['operations', 'workload', technicianId ?? 'own'],
    queryFn: ({ signal }) =>
      technicianId
        ? adminApi.workload(technicianId, signal)
        : technicianApi.workload(signal),
  });
  return (
    <Card className="detail-panel">
      <h2>Technician Workload</h2>
      {query.isPending ? (
        <Spinner label="Loading workload" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <p>
            <strong>{query.data.totalActive}</strong> active assignments ·{' '}
            <strong>{query.data.pendingAcceptance}</strong> awaiting acceptance
          </p>
          <div className="workload-buckets">
            {query.data.breakdown.map((bucket) => (
              <div key={`${bucket.status}-${bucket.priority}`}>
                <span>
                  {readable(bucket.status)} · {readable(bucket.priority)}
                </span>
                <strong>{bucket.count}</strong>
              </div>
            ))}
          </div>
          {!query.data.breakdown.length && <p>No active assignments.</p>}
        </>
      )}
    </Card>
  );
}
