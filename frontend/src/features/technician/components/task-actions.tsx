import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../../components/ui/button';
import { Alert, Card } from '../../../components/ui/feedback';
import { useAuth } from '../../auth/hooks/auth-context';
import { OperationDialog } from '../../requests/components/operation-dialog';
import {
  usePhotoUploads,
  photoLimits,
} from '../../requests/hooks/use-photo-uploads';
import { useRequestPages } from '../../requests/hooks/use-requests';
import { LocalPhoto } from '../../requests/components/photo-selection';
import { QueryError } from '../../requests/components/request-ui';
import type { MaintenanceRequest } from '../../requests/types';
import type { Assignment } from '../../requests/types/operations';
import { technicianApi, type WorkAction } from '../api/technician-api';
export function TaskActions({
  request,
  assignment,
}: {
  request: MaintenanceRequest;
  assignment: Assignment;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const photos = useRequestPages(request.id, 'attachments');
  const queue = usePhotoUploads('REPAIR_EVIDENCE');
  const [selected, setSelected] = useState<number[]>([]);
  const [selectionError, setSelectionError] = useState('');
  const uploaded = [
    ...(photos.data?.pages.flatMap((p) => p.content) ?? []),
    ...queue.photos.flatMap((photo) =>
      photo.attachment ? [photo.attachment] : [],
    ),
  ];
  const available = [
    ...new Map(
      uploaded
        .filter(
          (photo) =>
            photo.purpose === 'REPAIR_EVIDENCE' &&
            photo.assignmentId === assignment.id &&
            photo.uploadedBy === user?.id,
        )
        .map((photo) => [photo.id, photo]),
    ).values(),
  ];
  const chosen = selected.filter((id) =>
    available.some((photo) => photo.id === id),
  );
  const action = (operation: WorkAction, values: Record<string, unknown>) =>
    technicianApi.action(request.id, operation, {
      ...values,
      expectedUpdatedAt: request.updatedAt,
    });
  function noteAction(
    operation: WorkAction,
    label: string,
    required = false,
    max = 10000,
  ) {
    return (
      <OperationDialog
        key={operation}
        label={label}
        description={`Request #${request.id}. Notes remain private work information; use shared comments for participant updates.`}
        fields={[
          {
            name: 'notes',
            label: required
              ? 'Reason / work notes'
              : 'Private work notes (optional)',
            type: 'textarea',
            maxLength: max,
          },
        ]}
        initial={{ notes: '' }}
        schema={z.object({
          notes: required
            ? z
                .string()
                .trim()
                .min(5, 'Enter a meaningful note of at least 5 characters.')
                .max(max)
            : z.string().trim().max(max),
        })}
        onSubmit={(values) => action(operation, values)}
      />
    );
  }
  const workStarted = !!assignment.acceptedAt && !!assignment.startedAt;
  return (
    <Card className="detail-panel task-work">
      <h2>Work actions</h2>
      <div className="reporter-actions">
        {request.status === 'ASSIGNED' && !assignment.acceptedAt && (
          <OperationDialog
            label="Accept Assignment"
            description="Acknowledge responsibility for this current assignment."
            onSubmit={() => action('accept', {})}
          />
        )}{' '}
        {request.status === 'ASSIGNED' &&
          assignment.acceptedAt &&
          !assignment.startedAt &&
          noteAction('start', 'Start Work')}{' '}
        {request.status === 'IN_PROGRESS' &&
          workStarted &&
          noteAction('hold', 'Hold Work', true, 2000)}{' '}
        {request.status === 'ON_HOLD' &&
          workStarted &&
          noteAction('resume', 'Resume Work')}{' '}
        {['IN_PROGRESS', 'ON_HOLD'].includes(request.status) &&
          workStarted &&
          noteAction('progress', 'Add Progress Notes', true)}
      </div>
      {['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(request.status) && (
        <section>
          <h3>Repair evidence uploads</h3>
          <p className="hint">
            JPEG/PNG up to {photoLimits.bytes / 1048576} MB each. Uploads are
            saved independently. Select up to ten server-confirmed photos from
            this assignment for final resolution.
          </p>
          <input
            aria-label="Choose repair evidence"
            type="file"
            multiple
            accept="image/jpeg,image/png"
            disabled={queue.busy}
            onChange={(e) => {
              if (e.target.files) queue.select(e.target.files);
              e.target.value = '';
            }}
          />
          {queue.error && <Alert>{queue.error}</Alert>}
          <div className="selected-photos">
            {queue.photos.map((photo) => (
              <div className="selected-photo" key={photo.key}>
                <LocalPhoto file={photo.file} />
                <div>
                  <span className="photo-name">{photo.file.name}</span>
                  <p>
                    {photo.state === 'uploaded'
                      ? `Uploaded · Attachment #${photo.attachment?.id}`
                      : photo.state === 'uploading'
                        ? `Uploading ${photo.percent}%`
                        : photo.state === 'failed'
                          ? 'Upload failed'
                          : 'Selected locally — not uploaded'}
                  </p>
                  {photo.state === 'uploading' && (
                    <progress
                      value={photo.percent}
                      max={100}
                      aria-label={`Uploading ${photo.file.name}`}
                    />
                  )}{' '}
                  {photo.error && <p role="alert">{photo.error}</p>}
                  {['selected', 'failed'].includes(photo.state) && (
                    <Button
                      variant="outline"
                      disabled={queue.busy}
                      onClick={() => void queue.upload(request.id, photo)}
                    >
                      {photo.state === 'failed' ? 'Retry' : 'Upload'}{' '}
                      {photo.file.name}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {photos.isError && (
            <QueryError
              error={photos.error}
              retry={() => void photos.refetch()}
            />
          )}
          <fieldset className="evidence-options">
            <legend>
              Evidence selected for final resolution ({chosen.length}/10)
            </legend>
            {available.map((photo) => (
              <label key={photo.id}>
                <input
                  type="checkbox"
                  checked={chosen.includes(photo.id)}
                  onChange={(e) => {
                    if (e.target.checked && chosen.length >= 10) {
                      setSelectionError(
                        'Select at most ten evidence attachments.',
                      );
                      return;
                    }
                    setSelectionError('');
                    setSelected(
                      e.target.checked
                        ? [...chosen, photo.id]
                        : chosen.filter((id) => id !== photo.id),
                    );
                  }}
                />
                #{photo.id} · {photo.filename}
              </label>
            ))}
            {!available.length && (
              <p>No confirmed repair evidence for this assignment yet.</p>
            )}
          </fieldset>
          {selectionError && <Alert>{selectionError}</Alert>}
          {photos.hasNextPage && (
            <Button
              variant="ghost"
              disabled={photos.isFetchingNextPage}
              onClick={() => void photos.fetchNextPage()}
            >
              Load more uploaded evidence
            </Button>
          )}
        </section>
      )}
      {request.status === 'IN_PROGRESS' && workStarted && (
        <OperationDialog
          label="Mark as Resolved"
          description="Finish this assignment. Private diagnostic notes and the reporter-visible summary are separate. Uploaded photos remain saved if resolution is rejected."
          fields={[
            {
              name: 'repairNotes',
              label: 'Private repair notes',
              type: 'textarea',
              maxLength: 10000,
              hint: 'Private technician work log. Never copied into the public summary.',
            },
            {
              name: 'reporterSummary',
              label: 'Reporter-visible summary (optional)',
              type: 'textarea',
              maxLength: 10000,
              hint: 'Shared with the reporter. Do not include confidential diagnostic or administrative information.',
            },
          ]}
          initial={{ repairNotes: '', reporterSummary: '' }}
          schema={z.object({
            repairNotes: z.string().trim().min(5).max(10000),
            reporterSummary: z
              .string()
              .trim()
              .max(10000)
              .refine(
                (value) => !value || value.length >= 5,
                'Use at least 5 characters or leave empty.',
              ),
          })}
          disabled={queue.busy}
          onSubmit={async (values) => {
            await action('resolve', {
              repairNotes: values.repairNotes,
              ...(values.reporterSummary
                ? { reporterSummary: values.reporterSummary }
                : {}),
              evidenceAttachmentIds: chosen,
            });
            navigate('/technician/history');
          }}
        >
          <p>
            Selected confirmed evidence IDs:{' '}
            {chosen.length ? chosen.map((id) => `#${id}`).join(', ') : 'None'}
          </p>
        </OperationDialog>
      )}
      <h3>Your private work log</h3>
      <p className="plain-text">
        {assignment.repairNotes || 'No work notes recorded.'}
      </p>
    </Card>
  );
}
