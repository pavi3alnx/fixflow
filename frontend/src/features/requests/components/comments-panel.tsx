import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import { requestsApi } from '../api/requests-api';
import { useRefreshRequests, useRequestPages } from '../hooks/use-requests';
import type { RequestStatus } from '../types';
import { dateTime, QueryError, readable } from './request-ui';
import { ApiError } from '../../../services/api-client';
export function CommentsPanel({
  id,
  status,
}: {
  id: number;
  status: RequestStatus;
}) {
  const query = useRequestPages(id, 'comments');
  const refresh = useRefreshRequests();
  const [body, setBody] = useState('');
  const [validation, setValidation] = useState('');
  const post = useMutation({
    mutationFn: (text: string) => requestsApi.comment(id, text),
    onSuccess: async () => {
      setBody('');
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) await refresh();
    },
  });
  const readOnly = ['CLOSED', 'REJECTED'].includes(status);
  return (
    <Card className="detail-panel">
      <h2>Shared Comments</h2>
      <p className="hint">
        Visible to authorized participants. Share plain-text updates.
      </p>
      {query.isPending ? (
        <Spinner label="Loading comments" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <div className="comment-list">
            {query.data.pages
              .flatMap((page) => page.content)
              .map((comment) => (
                <article className="comment" key={comment.id}>
                  <div className="section-heading">
                    <strong>{readable(comment.authorRole)}</strong>
                    <time dateTime={comment.createdAt}>
                      {dateTime(comment.createdAt)}
                    </time>
                  </div>
                  <p className="plain-text">{comment.body}</p>
                </article>
              ))}
          </div>
          {!query.data.pages[0].totalElements && <p>No shared comments yet.</p>}
          {query.hasNextPage && (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Load more comments
            </Button>
          )}
        </>
      )}
      {readOnly ? (
        <p className="hint">
          This conversation is read-only because the request is{' '}
          {readable(status).toLowerCase()}.
        </p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (post.isPending) return;
            const trimmed = body.trim();
            if (!trimmed || trimmed.length > 5000) {
              setValidation('Enter a comment of 1 to 5000 characters.');
              return;
            }
            setValidation('');
            post.mutate(trimmed);
          }}
        >
          <label htmlFor="comment-body">New shared comment</label>
          <textarea
            id="comment-body"
            className="input request-textarea"
            rows={3}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={!!validation}
            aria-describedby="comment-error"
            disabled={post.isPending}
          />
          <p
            id="comment-error"
            role={validation ? 'alert' : undefined}
            className="field-error"
          >
            {validation}
          </p>
          <Button type="submit" disabled={post.isPending}>
            {post.isPending ? 'Posting…' : 'Post Comment'}
          </Button>
        </form>
      )}
      {post.isError && <QueryError error={post.error} />}
    </Card>
  );
}
