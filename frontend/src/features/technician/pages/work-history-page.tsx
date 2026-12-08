import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import { technicianApi } from '../api/technician-api';
import {
  dateTime,
  PageHeading,
  Pagination,
  QueryError,
  readable,
} from '../../requests/components/request-ui';
export function WorkHistoryPage() {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ['operations', 'work-history', page],
    queryFn: ({ signal }) => technicianApi.history(page, signal),
  });
  return (
    <>
      <PageHeading
        title="Work History"
        description="Your ended assignment episodes. These records do not restore access to former requests, conversations or protected photos."
      />
      {query.isPending ? (
        <Spinner label="Loading work history" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <div className="request-stack">
            {query.data.content.map((episode) => (
              <Card className="detail-panel" key={episode.assignmentId}>
                <div className="section-heading">
                  <h2>{episode.title}</h2>
                  <span className="request-id">
                    Request #{episode.requestId} · Episode #
                    {episode.assignmentId}
                  </span>
                </div>
                <p>
                  {readable(episode.endReason)} · {dateTime(episode.endedAt)}
                </p>
                {episode.resolvedAt && (
                  <p>Resolved {dateTime(episode.resolvedAt)}</p>
                )}
                <h3>Your private work notes</h3>
                <p className="plain-text">
                  {episode.repairNotes || 'No work notes recorded.'}
                </p>
                <h3>Reporter-visible summary</h3>
                <p className="plain-text">
                  {episode.reporterSummary || 'No public summary recorded.'}
                </p>
                <p>
                  Selected evidence IDs:{' '}
                  {episode.evidenceAttachmentIds.length
                    ? episode.evidenceAttachmentIds
                        .map((id) => `#${id}`)
                        .join(', ')
                    : 'None'}
                  . Downloads require current request access.
                </p>
                {episode.requestAccessible && (
                  <Link to={`/technician/requests/${episode.requestId}`}>
                    Open current task
                  </Link>
                )}
              </Card>
            ))}
          </div>
          {!query.data.content.length && (
            <EmptyState title="No ended assignments">
              Completed and reassigned work will appear here.
            </EmptyState>
          )}
          <Pagination {...query.data} onChange={setPage} />
        </>
      )}
    </>
  );
}
