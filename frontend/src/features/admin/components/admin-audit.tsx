import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import {
  dateTime,
  QueryError,
  readable,
} from '../../requests/components/request-ui';
import { adminApi } from '../api/admin-api';
export function AdminAudit({ id }: { id: number }) {
  const history = useInfiniteQuery({
    queryKey: ['requests', id, 'admin-audit'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => adminApi.audit(id, pageParam, signal),
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
  });
  const episodes = useInfiniteQuery({
    queryKey: ['requests', id, 'admin-assignments'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      adminApi.assignments(id, pageParam, signal),
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
  });
  return (
    <>
      <Card className="detail-panel">
        <h2>Administrator audit history</h2>
        <p className="hint">Privileged reasons and audit actors. ADMIN only.</p>
        {history.isPending ? (
          <Spinner />
        ) : history.isError ? (
          <QueryError
            error={history.error}
            retry={() => void history.refetch()}
          />
        ) : (
          <>
            {history.data.pages
              .flatMap((page) => page.content)
              .map((entry) => (
                <article key={entry.id} className="comment">
                  <strong>
                    {entry.previousStatus
                      ? `${readable(entry.previousStatus)} → `
                      : ''}
                    {readable(entry.newStatus)}
                  </strong>
                  <p>
                    Actor #{entry.actorId} · {dateTime(entry.changedAt)}
                  </p>
                  {entry.reason && <p className="plain-text">{entry.reason}</p>}
                </article>
              ))}
            {history.hasNextPage && (
              <Button
                disabled={history.isFetchingNextPage}
                onClick={() => void history.fetchNextPage()}
              >
                Load more audit events
              </Button>
            )}
          </>
        )}
      </Card>
      <Card className="detail-panel">
        <h2>Assignment episodes</h2>
        {episodes.isPending ? (
          <Spinner />
        ) : episodes.isError ? (
          <QueryError
            error={episodes.error}
            retry={() => void episodes.refetch()}
          />
        ) : (
          <>
            {!episodes.data.pages[0].totalElements && (
              <p>No assignments recorded.</p>
            )}
            {episodes.data.pages
              .flatMap((page) => page.content)
              .map(({ assignment: a, assignedBy, reassignmentReason }) => (
                <article className="comment" key={a.id}>
                  <h3>
                    Episode #{a.id} · Technician #{a.technicianId}
                  </h3>
                  <p>
                    Assigned by #{assignedBy} · {dateTime(a.assignedAt)}
                  </p>
                  <p>
                    {a.endReason ? readable(a.endReason) : 'Current assignment'}
                    {a.resolvedAt
                      ? ` · Resolved ${dateTime(a.resolvedAt)}`
                      : ''}
                  </p>
                  {reassignmentReason && (
                    <p className="plain-text">
                      Reassignment reason: {reassignmentReason}
                    </p>
                  )}
                  <p className="plain-text">
                    {a.repairNotes || 'No private work notes.'}
                  </p>
                  <p>
                    Selected evidence IDs:{' '}
                    {a.evidenceAttachmentIds.join(', ') || 'None'}
                  </p>
                </article>
              ))}
            {episodes.hasNextPage && (
              <Button
                disabled={episodes.isFetchingNextPage}
                onClick={() => void episodes.fetchNextPage()}
              >
                Load more assignments
              </Button>
            )}
          </>
        )}
      </Card>
    </>
  );
}
