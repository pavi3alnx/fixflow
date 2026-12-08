import { Button } from '../../../components/ui/button';
import { Spinner } from '../../../components/ui/feedback';
import { useRequestPages } from '../hooks/use-requests';
import { dateTime, QueryError, readable, StatusBadge } from './request-ui';
export function StatusTimeline({ id }: { id: number }) {
  const query = useRequestPages(id, 'history');
  return (
    <section className="history-section">
      <h2>Maintenance workflow timeline</h2>
      {query.isPending ? (
        <Spinner label="Loading status history" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <ol className="status-timeline">
            {query.data.pages
              .flatMap((page) => page.content)
              .map((entry) => (
                <li key={entry.id}>
                  <StatusBadge status={entry.newStatus} />
                  <p>
                    {entry.previousStatus
                      ? `${readable(entry.previousStatus)} → ${readable(entry.newStatus)}`
                      : 'Request submitted'}
                  </p>
                  <time dateTime={entry.changedAt}>
                    {dateTime(entry.changedAt)}
                  </time>
                </li>
              ))}
          </ol>
          {!query.data.pages[0].totalElements && (
            <p>No status history is available.</p>
          )}
          {query.hasNextPage && (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Load more history
            </Button>
          )}
        </>
      )}
    </section>
  );
}
