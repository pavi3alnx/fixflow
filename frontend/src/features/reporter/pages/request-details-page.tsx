import { Link, useParams } from 'react-router-dom';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import { ApiError } from '../../../services/api-client';
import {
  useRequest,
  useRefreshRequests,
} from '../../requests/hooks/use-requests';
import {
  dateTime,
  PageHeading,
  QueryError,
  readable,
  StatusBadge,
} from '../../requests/components/request-ui';
import { StatusTimeline } from '../../requests/components/status-timeline';
import { CommentsPanel } from '../../requests/components/comments-panel';
import { PhotoGallery } from '../../requests/components/photo-gallery';
import { ResolutionActions } from '../../requests/components/resolution-actions';
export function RequestDetailsPage() {
  const { id } = useParams();
  const numericId = Number(id);
  const query = useRequest(numericId);
  const refresh = useRefreshRequests();
  if (!Number.isSafeInteger(numericId) || numericId <= 0)
    return <QueryError error={new ApiError('Unavailable', 404)} />;
  if (query.isPending) return <Spinner label="Loading request details" />;
  if (query.isError)
    return (
      <QueryError error={query.error} retry={() => void query.refetch()} />
    );
  const request = query.data;
  return (
    <>
      <Link className="back-link" to="/reporter/requests">
        ← Back to My Requests
      </Link>
      <Card className="request-detail-header">
        <div className="request-card-top">
          <span className="request-id">#{request.id}</span>
          <StatusBadge status={request.status} />
          <span
            className={`priority priority-${request.priority.toLowerCase()}`}
          >
            Official priority: {readable(request.priority)}
          </span>
          <span className="hint">
            Reporter suggested: {readable(request.suggestedPriority)}
          </span>
        </div>
        <PageHeading
          title={request.title}
          description={`${request.building.name || request.building.code} · ${request.room ? request.room.name || request.room.code : 'Building-wide'} · ${request.category.name}`}
        >
          {request.status === 'OPEN' && (
            <Button asChild variant="outline">
              <Link to={`/reporter/requests/${request.id}/edit`}>
                Edit Open Request
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            disabled={query.isFetching}
            onClick={() => void refresh()}
          >
            Refresh details
          </Button>
        </PageHeading>
        <div className="request-meta">
          <span>Submitted {dateTime(request.createdAt)}</span>
          <span>Updated {dateTime(request.updatedAt)}</span>
        </div>
        <StatusTimeline key={request.id} id={request.id} />
      </Card>
      <ResolutionActions key={request.id} request={request} />
      <div className="reporter-columns detail-columns">
        <div className="request-stack">
          <Card className="detail-panel">
            <h2>Issue description</h2>
            <p className="plain-text">{request.description}</p>
          </Card>
          <PhotoGallery key={request.id} id={request.id} />
          <Card className="detail-panel">
            <h2>Resolution &amp; technician information</h2>
            <p>
              Repair notes and technician identity are not available in the
              reporter response. The timeline and uploaded photos above show the
              information currently shared with you.
            </p>
            <p className="hint">
              A work episode number groups uploads; it does not confirm that a
              photo was selected as resolution evidence.
            </p>
          </Card>
        </div>
        <CommentsPanel
          key={request.id}
          id={request.id}
          status={request.status}
        />
      </div>
    </>
  );
}
