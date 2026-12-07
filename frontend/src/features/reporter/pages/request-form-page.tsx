import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Alert, Card, Spinner } from '../../../components/ui/feedback';
import { ApiError } from '../../../services/api-client';
import { requestsApi } from '../../requests/api/requests-api';
import {
  useRequest,
  useRefreshRequests,
} from '../../requests/hooks/use-requests';
import { usePhotoUploads } from '../../requests/hooks/use-photo-uploads';
import { PageHeading, QueryError } from '../../requests/components/request-ui';
import { RequestForm } from '../../requests/components/request-form';
import { PhotoSelection } from '../../requests/components/photo-selection';
import type { MaintenanceRequest, RequestInput } from '../../requests/types';
export function RequestFormPage({ edit = false }: { edit?: boolean }) {
  const { id } = useParams();
  const numericId = Number(id);
  const query = useRequest(edit ? numericId : NaN);
  const [created, setCreated] = useState<MaintenanceRequest>();
  const [error, setError] = useState<unknown>();
  const navigate = useNavigate();
  const refresh = useRefreshRequests();
  const queue = usePhotoUploads();
  if (edit && (!Number.isSafeInteger(numericId) || numericId <= 0))
    return <QueryError error={new ApiError('Unavailable', 404)} />;
  if (edit && query.isPending)
    return <Spinner label="Loading request to edit" />;
  if (edit && query.isError)
    return (
      <QueryError error={query.error} retry={() => void query.refetch()} />
    );
  if (edit && query.data?.status !== 'OPEN')
    return (
      <>
        <PageHeading
          title="This request can no longer be edited"
          description="Only open requests can be edited. Its status may have changed while you were working."
        />
        <Button asChild>
          <Link to={`/reporter/requests/${numericId}`}>
            View current request
          </Link>
        </Button>
      </>
    );
  async function submit(input: RequestInput) {
    setError(undefined);
    try {
      const saved = edit
        ? await requestsApi.update(numericId, input)
        : await requestsApi.create(input);
      if (edit) {
        await refresh();
        navigate(`/reporter/requests/${saved.id}`);
        return;
      }
      setCreated(saved);
      // Persistence succeeded. Media failure must never resubmit the request.
      for (const photo of queue.photos) await queue.upload(saved.id, photo);
      await refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 409
          ? new Error(
              'The request or its selections changed. Reload the latest data and check active locations before trying again.',
            )
          : caught,
      );
      if (edit) await refresh();
      throw caught;
    }
  }
  if (created)
    return (
      <>
        <PageHeading
          title="Request submitted"
          description="Your report has been saved. Facilities will review it and set the official priority."
        />
        <Card className="submission-success">
          <CheckCircle2 size={36} aria-hidden="true" />
          <h2>Request #{created.id}</h2>
          <p>{created.title}</p>
          <Alert success>Your request is saved with status Open.</Alert>
          <PhotoSelection queue={queue} requestId={created.id} />
          {queue.busy && (
            <Spinner label="Uploading selected photos — keep this page open" />
          )}
          {queue.photos.some((photo) => photo.state === 'failed') && (
            <Alert>
              Your request is saved, but some photos were not confirmed. Check
              its gallery before retrying failed uploads. Leaving this page
              clears the selected files.
            </Alert>
          )}
          <div className="reporter-actions">
            <Button asChild>
              <Link to={`/reporter/requests/${created.id}`}>View request</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/reporter/requests">My Requests</Link>
            </Button>
          </div>
        </Card>
      </>
    );
  return (
    <>
      <PageHeading
        title={edit ? 'Edit Open Request' : 'Report a Campus Maintenance Issue'}
        description={
          edit
            ? 'Update your report before facilities verification. Inactive selections need active replacements.'
            : 'Provide location details and photos so facilities can review and dispatch a technician.'
        }
      />
      {error && (
        <QueryError
          error={error}
          retry={edit ? () => void query.refetch() : undefined}
        />
      )}
      <div className="reporter-columns form-columns">
        <Card className="request-form-card">
          <RequestForm
            key={edit ? query.data?.id : 'new'}
            existing={edit ? query.data : undefined}
            onSubmit={submit}
          >
            {!edit && <PhotoSelection queue={queue} />}
          </RequestForm>
        </Card>
        <Card className="next-steps">
          <h2>What happens next</h2>
          <ol>
            <li>
              <strong>Verification</strong>
              <p>
                Facilities reviews your report and sets the official priority.
              </p>
            </li>
            <li>
              <strong>Technician dispatch</strong>
              <p>An assigned technician updates progress as work proceeds.</p>
            </li>
            <li>
              <strong>Repair confirmation</strong>
              <p>
                Review the resolution and confirm the repair or explain why the
                issue needs reopening.
              </p>
            </li>
          </ol>
        </Card>
      </div>
    </>
  );
}
