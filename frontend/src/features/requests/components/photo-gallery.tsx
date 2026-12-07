import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import { requestsApi } from '../api/requests-api';
import { useRequestPages } from '../hooks/use-requests';
import type { Attachment } from '../types';
import { dateTime, QueryError } from './request-ui';
function ProtectedPhoto({
  attachment,
  requestId,
}: {
  attachment: Attachment;
  requestId: number;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setUrl('');
    setError(undefined);
    requestsApi
      .download(requestId, attachment.id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        if (!['image/png', 'image/jpeg'].includes(blob.type))
          throw new Error('The server did not return a supported image.');
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [requestId, attachment.id, attempt]);
  return (
    <figure className="gallery-photo">
      {error ? (
        <QueryError
          error={error}
          retry={() => setAttempt((value) => value + 1)}
        />
      ) : url ? (
        <>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={`View ${attachment.filename}`}
          >
            <img
              src={url}
              alt={attachment.filename}
              onError={() =>
                setError(new Error('Unable to display this image.'))
              }
            />
          </a>
          <a
            className="photo-download"
            href={url}
            download={`photo-${attachment.id}.${attachment.mediaType === 'image/png' ? 'png' : 'jpg'}`}
          >
            Download photo
          </a>
        </>
      ) : (
        <Spinner label="Loading protected photo" />
      )}
      <figcaption>
        <span className="photo-name">{attachment.filename}</span>
        <small>
          {(attachment.sizeBytes / 1024).toFixed(0)} KB ·{' '}
          {dateTime(attachment.createdAt)}
        </small>
      </figcaption>
    </figure>
  );
}
export function PhotoGallery({ id }: { id: number }) {
  const query = useRequestPages(id, 'attachments');
  const attachments = query.data?.pages.flatMap((page) => page.content) ?? [];
  const issues = attachments.filter((file) => file.purpose === 'ISSUE_PHOTO');
  const evidence = attachments.filter(
    (file) => file.purpose === 'REPAIR_EVIDENCE',
  );
  const episodes = [...new Set(evidence.map((file) => file.assignmentId))];
  return (
    <Card className="detail-panel">
      <h2>Photos &amp; repair evidence</h2>
      {query.isPending ? (
        <Spinner label="Loading photo metadata" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <h3>Original issue photos</h3>
          {issues.length ? (
            <div className="photo-grid">
              {issues.map((file) => (
                <ProtectedPhoto
                  key={file.id}
                  attachment={file}
                  requestId={id}
                />
              ))}
            </div>
          ) : (
            <p>No issue photos on this page.</p>
          )}
          {episodes.map((episode) => (
            <section key={episode ?? 'legacy'}>
              <h3>
                {episode === null
                  ? 'Repair uploads · Episode unavailable'
                  : `Repair uploads · Work episode #${episode}`}
              </h3>
              <p className="hint">
                Uploaded repair photos. The reporter API does not identify which
                photos were selected as final resolution evidence.
              </p>
              <div className="photo-grid">
                {evidence
                  .filter((file) => file.assignmentId === episode)
                  .map((file) => (
                    <ProtectedPhoto
                      key={file.id}
                      attachment={file}
                      requestId={id}
                    />
                  ))}
              </div>
            </section>
          ))}
          {!attachments.length && <p>No attachments have been uploaded.</p>}
          {query.hasNextPage && (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Load more photos
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
