import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import { ApiError } from '../../../services/api-client';
import { technicianApi } from '../../technician/api/technician-api';
import { useRequest } from '../hooks/use-requests';
import { useRefreshOperations } from '../hooks/use-operations';
import {
  dateTime,
  PageHeading,
  QueryError,
  readable,
  StatusBadge,
} from './request-ui';
import { StatusTimeline } from './status-timeline';
import { CommentsPanel } from './comments-panel';
import { PhotoGallery } from './photo-gallery';
import { TaskActions } from '../../technician/components/task-actions';
import { AdminRequestActions } from '../../admin/components/admin-request-actions';
import { AdminAudit } from '../../admin/components/admin-audit';
export function OperationsDetails({ role }: { role: 'admin' | 'technician' }) {
  const { id } = useParams();
  const numericId = Number(id);
  const request = useRequest(numericId);
  const refresh = useRefreshOperations();
  const assignment = useQuery({
    queryKey: ['requests', numericId, 'assignment'],
    queryFn: ({ signal }) => technicianApi.assignment(numericId, signal),
    enabled:
      Number.isSafeInteger(numericId) && numericId > 0 && request.isSuccess,
  });
  if (!Number.isSafeInteger(numericId) || numericId <= 0)
    return <QueryError error={new ApiError('Unavailable', 404)} />;
  if (request.isPending) return <Spinner label="Loading request details" />;
  if (request.isError)
    return <QueryError error={request.error} retry={() => void refresh()} />;
  if (assignment.isPending)
    return <Spinner label="Loading current assignment" />;
  const missing =
    assignment.isError &&
    assignment.error instanceof ApiError &&
    assignment.error.status === 404;
  if (assignment.isError && (role === 'technician' || !missing))
    return <QueryError error={assignment.error} retry={() => void refresh()} />;
  // A failed refetch retains old query data; 404 ends current assignment visibility.
  const currentAssignment = missing ? undefined : assignment.data;
  const r = request.data;
  return (
    <>
      <Link className="back-link" to={`/${role}/requests`}>
        ← Back to requests
      </Link>
      <Card className="request-detail-header">
        <div className="request-card-top">
          <span className="request-id">#{r.id}</span>
          <StatusBadge status={r.status} />
          <span className="priority">
            Official priority: {readable(r.priority)}
          </span>
          <span>Suggested: {readable(r.suggestedPriority)}</span>
        </div>
        <PageHeading
          title={r.title}
          description={`${r.building.name} · ${r.room?.name || r.room?.code || 'Building-wide'} · ${r.category.name}`}
        >
          <Button
            variant="ghost"
            disabled={request.isFetching || assignment.isFetching}
            onClick={() => void refresh()}
          >
            Refresh details
          </Button>
        </PageHeading>
        <p className="hint">
          Submitted {dateTime(r.createdAt)} · Updated {dateTime(r.updatedAt)}
        </p>
        <StatusTimeline key={r.id} id={r.id} />
      </Card>
      <div className="reporter-columns detail-columns">
        <div className="request-stack">
          <Card className="detail-panel">
            <h2>Reported problem</h2>
            <p className="plain-text">{r.description}</p>
          </Card>
          <Card className="detail-panel">
            <h2>Current assignment</h2>
            {currentAssignment ? (
              <>
                <p>
                  Episode #{currentAssignment.id} · Technician #
                  {currentAssignment.technicianId}
                </p>
                <p>Assigned {dateTime(currentAssignment.assignedAt)}</p>
                <p>
                  Accepted:{' '}
                  {currentAssignment.acceptedAt
                    ? dateTime(currentAssignment.acceptedAt)
                    : 'Awaiting acceptance'}
                </p>
                <p>
                  Started:{' '}
                  {currentAssignment.startedAt
                    ? dateTime(currentAssignment.startedAt)
                    : 'Not started'}
                </p>
              </>
            ) : (
              <p>No current assignment.</p>
            )}
          </Card>
          {role === 'technician' && currentAssignment ? (
            <TaskActions
              key={currentAssignment.id}
              request={r}
              assignment={currentAssignment}
            />
          ) : (
            <AdminRequestActions
              key={r.id}
              request={r}
              assignment={currentAssignment}
            />
          )}
          <PhotoGallery key={r.id} id={r.id} />
          {role === 'admin' && <AdminAudit key={r.id} id={r.id} />}
        </div>
        <CommentsPanel key={r.id} id={r.id} status={r.status} />
      </div>
    </>
  );
}
