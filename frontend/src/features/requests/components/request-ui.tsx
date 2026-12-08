import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Alert, Card } from '../../../components/ui/feedback';
import { ApiError } from '../../../services/api-client';
import type { MaintenanceRequest, RequestStatus } from '../types';

export function readable(value: string) {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (x) => x.toUpperCase());
}
export function dateTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`request-status status-${status.toLowerCase()}`}>
      {readable(status)}
    </span>
  );
}
export function QueryError({
  error,
  retry,
}: {
  error?: unknown;
  retry?: () => void;
}) {
  const concealed =
    error instanceof ApiError && [403, 404].includes(error.status ?? 0);
  return (
    <Alert>
      <p>
        {concealed
          ? 'This resource is unavailable or you do not have access.'
          : error instanceof Error
            ? error.message
            : 'Unable to load this information.'}
      </p>
      {retry && (
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}
export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="reporter-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="reporter-actions">{children}</div>}
    </header>
  );
}
export function RequestCard({
  request,
  base = '/reporter',
}: {
  request: MaintenanceRequest;
  base?: string;
}) {
  return (
    <Card className="request-card">
      <div className="request-card-top">
        <span className="request-id">#{request.id}</span>
        <StatusBadge status={request.status} />
        <span className={`priority priority-${request.priority.toLowerCase()}`}>
          {readable(request.priority)} priority
        </span>
      </div>
      <h3>
        <Link to={`${base}/requests/${request.id}`}>
          {request.title}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </h3>
      <div className="request-meta">
        <span>
          <MapPin size={14} aria-hidden="true" />
          {request.building.name ?? request.building.code}
          {request.room
            ? ` · ${request.room.name || request.room.code}`
            : ' · Building-wide'}
        </span>
        <span>{request.category.name}</span>
        <span>Updated {dateTime(request.updatedAt)}</span>
      </div>
    </Card>
  );
}
export function Pagination({
  page,
  totalPages,
  totalElements,
  pending,
  onChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  pending?: boolean;
  onChange: (page: number) => void;
}) {
  return (
    <div className="pagination" aria-label="Pagination">
      <p>
        {totalElements} results · Page {totalPages ? page + 1 : 0} of{' '}
        {totalPages}
      </p>
      <div className="reporter-actions">
        <Button
          variant="outline"
          disabled={page === 0 || pending}
          onClick={() => onChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          disabled={page + 1 >= totalPages || pending}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
