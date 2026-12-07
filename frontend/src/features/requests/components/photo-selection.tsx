import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Alert } from '../../../components/ui/feedback';
import { photoLimits, type usePhotoUploads } from '../hooks/use-photo-uploads';
export function LocalPhoto({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url ? (
    <img className="photo-preview" src={url} alt={`Selected: ${file.name}`} />
  ) : null;
}
export function PhotoSelection({
  queue,
  requestId,
  disabled,
}: {
  queue: ReturnType<typeof usePhotoUploads>;
  requestId?: number;
  disabled?: boolean;
}) {
  return (
    <section className="photo-selection">
      <h3>Issue photos</h3>
      <p className="hint">
        JPEG or PNG, up to {photoLimits.bytes / 1048576} MB each and{' '}
        {photoLimits.files} photos per request. Photos upload after the request
        is saved.
      </p>
      {!requestId && (
        <label className="upload-drop">
          Choose photos
          <input
            type="file"
            aria-label="Choose issue photos"
            accept="image/jpeg,image/png"
            multiple
            disabled={disabled}
            onChange={(event) => {
              if (event.target.files) queue.select(event.target.files);
              event.target.value = '';
            }}
          />
        </label>
      )}
      {queue.error && <Alert>{queue.error}</Alert>}
      <div className="selected-photos">
        {queue.photos.map((photo) => (
          <div className="selected-photo" key={photo.key}>
            <LocalPhoto file={photo.file} />
            <div>
              <span className="photo-name">{photo.file.name}</span>
              <small>
                {(photo.file.size / 1048576).toFixed(2)} MB ·{' '}
                {photo.state === 'uploading'
                  ? `Uploading ${photo.percent}%`
                  : photo.state === 'uploaded'
                    ? 'Uploaded — confirmed by server'
                    : photo.state === 'failed'
                      ? 'Upload failed'
                      : 'Selected — not uploaded'}
              </small>
              {photo.error && <p role="alert">{photo.error}</p>}
              {photo.state === 'uploading' && (
                <progress
                  max={100}
                  value={photo.percent}
                  aria-label={`Uploading ${photo.file.name}`}
                />
              )}
              {requestId && photo.state === 'failed' && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void queue.upload(requestId, photo)}
                >
                  Retry {photo.file.name}
                </Button>
              )}
              {!requestId && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => queue.remove(photo.key)}
                >
                  Remove {photo.file.name}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
