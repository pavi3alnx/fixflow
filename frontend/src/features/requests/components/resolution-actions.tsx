import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Alert } from '../../../components/ui/feedback';
import { ApiError } from '../../../services/api-client';
import { requestsApi } from '../api/requests-api';
import { useRefreshRequests } from '../hooks/use-requests';
import type { MaintenanceRequest } from '../types';
import { QueryError } from './request-ui';
export function ResolutionActions({
  request,
}: {
  request: MaintenanceRequest;
}) {
  const [action, setAction] = useState<'confirmation' | 'reopening' | null>(
    null,
  );
  const [notes, setNotes] = useState('');
  const [validation, setValidation] = useState('');
  const [conflict, setConflict] = useState(false);
  const [success, setSuccess] = useState('');
  const refresh = useRefreshRequests();
  const mutation = useMutation({
    mutationFn: () =>
      requestsApi.decision(
        request.id,
        action!,
        request.updatedAt,
        notes.trim() || undefined,
      ),
    onSuccess: async () => {
      setAction(null);
      setSuccess(
        action === 'confirmation'
          ? 'Repair confirmed. Administrative closure is a separate step.'
          : 'Request reopened for facilities reassessment.',
      );
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setConflict(true);
        await refresh();
      }
    },
  });
  function open(next: 'confirmation' | 'reopening') {
    mutation.reset();
    setNotes('');
    setValidation('');
    setConflict(false);
    setAction(next);
  }
  return (
    <>
      {success && <Alert success>{success}</Alert>}
      {request.status === 'RESOLVED' && (
        <div className="resolution-banner">
          <div>
            <h2>Does the repair resolve your issue?</h2>
            <p>
              Review the available information, then confirm or explain why more
              work is needed.
            </p>
          </div>
          <div className="reporter-actions">
            <Button variant="outline" onClick={() => open('reopening')}>
              Reopen Issue
            </Button>
            <Button onClick={() => open('confirmation')}>Confirm Repair</Button>
          </div>
        </div>
      )}
      <Dialog.Root
        open={action !== null}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setAction(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog-content">
            <Dialog.Title>
              {action === 'confirmation'
                ? 'Confirm this repair?'
                : 'Reopen this request?'}
            </Dialog.Title>
            <Dialog.Description>
              {action === 'confirmation'
                ? 'Confirm that the issue is fixed. Facilities will handle final closure.'
                : 'Describe why the issue persists. Facilities will reassess your request.'}
            </Dialog.Description>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (mutation.isPending || conflict) return;
                const length = notes.trim().length;
                if (length > 2000 || (action === 'reopening' && length < 5)) {
                  setValidation(
                    'Reopening needs a meaningful reason of 5 to 2000 characters. Confirmation notes must be at most 2000 characters.',
                  );
                  return;
                }
                setValidation('');
                mutation.mutate();
              }}
            >
              <label htmlFor="resolution-notes">
                {action === 'reopening'
                  ? 'Reason for reopening'
                  : 'Confirmation notes (optional)'}
              </label>
              <textarea
                id="resolution-notes"
                className="input request-textarea"
                rows={4}
                maxLength={2000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={mutation.isPending || conflict}
                aria-invalid={!!validation}
                aria-describedby="resolution-error"
              />
              <p
                id="resolution-error"
                className="field-error"
                role={validation ? 'alert' : undefined}
              >
                {validation}
              </p>
              {conflict ? (
                <Alert>
                  The request changed or its resolution preconditions were not
                  met. Current details have been refreshed. Close this dialog
                  and review them before trying again.
                </Alert>
              ) : (
                mutation.isError && <QueryError error={mutation.error} />
              )}
              <div className="form-footer">
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => setAction(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    mutation.isPending ||
                    conflict ||
                    request.status !== 'RESOLVED'
                  }
                >
                  {mutation.isPending
                    ? 'Saving decision…'
                    : action === 'confirmation'
                      ? 'Confirm repair'
                      : 'Reopen request'}
                </Button>
              </div>
            </form>
            <Dialog.Close
              className="dialog-close"
              aria-label="Close dialog"
              disabled={mutation.isPending}
            >
              <X size={20} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
