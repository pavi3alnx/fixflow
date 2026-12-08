import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import { requestsApi } from '../api/requests-api';
import { dateTime, QueryError } from './request-ui';
import { ProtectedPhoto } from './photo-gallery';

export function ReporterWorkPanel({ id }: { id: number }) {
  const query = useInfiniteQuery({
    queryKey: ['requests', id, 'reporter-work'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      requestsApi.reporterWork(id, pageParam, signal),
    getNextPageParam: (last) =>
      last.resolutions.page + 1 < last.resolutions.totalPages
        ? last.resolutions.page + 1
        : undefined,
  });
  const latest = query.data?.pages.at(-1);
  const episodes =
    query.data?.pages.flatMap((page) => page.resolutions.content) ?? [];
  return (
    <Card className="detail-panel">
      <h2>Technician &amp; resolution details</h2>
      {query.isPending ? (
        <Spinner label="Loading technician and resolution details" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <section>
            <h3>Current assignment</h3>
            {latest?.currentAssignment ? (
              <>
                <p>{latest.currentAssignment.technician.fullName}</p>
                <p className="hint">
                  Assigned {dateTime(latest.currentAssignment.assignedAt)}
                </p>
              </>
            ) : (
              <p>No current technician assignment.</p>
            )}
          </section>
          <h3>Completed resolutions</h3>
          {!episodes.length && (
            <p>No completed resolution has been recorded.</p>
          )}
          {episodes.map((episode) => (
            <section
              key={episode.assignmentId}
              className="resolution-episode"
              aria-label={`Resolution episode ${episode.assignmentId}`}
            >
              <div className="section-heading">
                <h3>Work episode #{episode.assignmentId}</h3>
                <span className="badge">
                  {latest?.currentResolutionAssignmentId ===
                  episode.assignmentId
                    ? 'Current resolution'
                    : 'Historical resolution'}
                </span>
              </div>
              <p>Technician: {episode.technician.fullName}</p>
              <p className="hint">
                Resolved{' '}
                <time dateTime={episode.resolvedAt}>
                  {dateTime(episode.resolvedAt)}
                </time>
              </p>
              {episode.summary !== null ? (
                <p className="plain-text">{episode.summary}</p>
              ) : (
                <p className="hint">
                  A reporter-visible summary was not recorded for this
                  resolution.
                </p>
              )}
              <h3>Selected final repair evidence</h3>
              {episode.evidence.length ? (
                <div className="photo-grid">
                  {episode.evidence.map((photo) => (
                    <ProtectedPhoto
                      key={photo.id}
                      requestId={id}
                      attachment={photo}
                    />
                  ))}
                </div>
              ) : (
                <p>
                  No final evidence attachments were selected for this
                  resolution.
                </p>
              )}
            </section>
          ))}
          {query.hasNextPage && (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Load more resolutions
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
