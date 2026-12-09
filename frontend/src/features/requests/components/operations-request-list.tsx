import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import { useRequests } from '../hooks/use-requests';
import { priorities, statuses } from '../types';
import { CatalogSelect } from './catalog-select';
import {
  PageHeading,
  Pagination,
  QueryError,
  readable,
  StatusBadge,
  dateTime,
} from './request-ui';
export function OperationsRequestList({
  role,
  queue,
}: {
  role: 'admin' | 'technician';
  queue?: 'verification' | 'assignments' | 'active' | 'assigned';
}) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const currentSearch = params.get('search') ?? '';
  useEffect(() => {
    setSearch(currentSearch);
  }, [currentSearch]);
  const page = Math.min(
    100000,
    Math.max(0, Math.trunc(Number(params.get('page')) || 0)),
  );
  const fixedStatus =
    queue === 'verification'
      ? 'OPEN'
      : queue === 'assignments'
        ? 'VERIFIED'
        : queue === 'assigned'
          ? 'ASSIGNED'
          : undefined;
  const availableStatuses: readonly string[] =
    role === 'admin'
      ? statuses
      : queue === 'active'
        ? ['IN_PROGRESS', 'ON_HOLD']
        : ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];
  const status =
    fixedStatus ??
    (availableStatuses.includes(params.get('status') ?? '')
      ? params.get('status')!
      : queue === 'active'
        ? 'IN_PROGRESS'
        : '');
  const priority = priorities.find((p) => p === params.get('priority'));
  const sorts = [
    'updatedAt,desc',
    'createdAt,desc',
    'createdAt,asc',
    'title,asc',
  ];
  const sort = sorts.find((s) => s === params.get('sort')) ?? sorts[0];
  const query = useRequests({
    page,
    size: 10,
    submittedFrom: params.get('submittedFrom') || undefined,
    submittedTo: params.get('submittedTo') || undefined,
    search: params.get('search')?.slice(0, 100) ?? '',
    status: status || undefined,
    priority,
    sort,
    buildingId: Number(params.get('buildingId')) || undefined,
    categoryId: Number(params.get('categoryId')) || undefined,
  });
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  const title =
    queue === 'verification'
      ? 'Verification Queue'
      : queue === 'assignments'
        ? 'Assignments'
        : queue === 'active'
          ? 'Active Tasks'
          : queue === 'assigned'
            ? 'Assigned Work'
            : 'Maintenance Requests';
  return (
    <>
      <PageHeading
        title={title}
        description={
          role === 'technician'
            ? 'Only your current assignments are shown. Open a task to accept, start or update work.'
            : 'Review persisted requests, set official priorities and coordinate maintenance.'
        }
      />
      <Card className="request-filters">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            filter('search', search.trim());
          }}
        >
          <label htmlFor="operations-search">Search title or description</label>
          <div className="reporter-actions">
            <Input
              id="operations-search"
              maxLength={100}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button>Search</Button>
          </div>
        </form>
        <div className="filter-grid">
          <label>
            Created from (UTC)
            <Input
              type="date"
              value={params.get('submittedFrom')?.slice(0, 10) ?? ''}
              onChange={(e) =>
                filter(
                  'submittedFrom',
                  e.target.value ? e.target.value + 'T00:00:00Z' : '',
                )
              }
            />
          </label>
          <label>
            Created before (UTC, exclusive)
            <Input
              type="date"
              value={params.get('submittedTo')?.slice(0, 10) ?? ''}
              onChange={(e) =>
                filter(
                  'submittedTo',
                  e.target.value ? e.target.value + 'T00:00:00Z' : '',
                )
              }
            />
          </label>
          <label>
            Status
            <select
              className="input"
              value={status}
              disabled={!!fixedStatus}
              onChange={(e) => filter('status', e.target.value)}
            >
              {!fixedStatus && queue !== 'active' && (
                <option value="">All statuses</option>
              )}
              {(fixedStatus ? [fixedStatus] : availableStatuses).map((s) => (
                <option key={s} value={s}>
                  {readable(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Official priority
            <select
              className="input"
              value={priority ?? ''}
              onChange={(e) => filter('priority', e.target.value)}
            >
              <option value="">All priorities</option>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select
              className="input"
              value={sort}
              onChange={(e) => filter('sort', e.target.value)}
            >
              {sorts.map((s) => (
                <option key={s} value={s}>
                  {readable(s.split(',')[0])} ·{' '}
                  {s.endsWith('desc') ? 'Descending' : 'Ascending'}
                </option>
              ))}
            </select>
          </label>
          <div>
            <label htmlFor="ops-building">Building</label>
            <CatalogSelect
              id="ops-building"
              resource="buildings"
              value={Number(params.get('buildingId')) || null}
              onChange={(id) => filter('buildingId', id ? String(id) : '')}
            />
          </div>
          <div>
            <label htmlFor="ops-category">Category</label>
            <CatalogSelect
              id="ops-category"
              resource="categories"
              value={Number(params.get('categoryId')) || null}
              onChange={(id) => filter('categoryId', id ? String(id) : '')}
            />
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setSearch('');
              setParams({});
            }}
          >
            Clear filters
          </Button>
        </div>
      </Card>
      <p className="filter-feedback" role="status">
        {query.isFetching ? 'Updating results. ' : ''}Active filters:{' '}
        {Array.from(params.entries())
          .filter(([key]) => key !== 'page')
          .map(
            ([key, value]) =>
              `${({ submittedFrom: 'Created from UTC', submittedTo: 'Created before UTC', buildingId: 'Building', categoryId: 'Category', priority: 'Official priority', search: 'Search', status: 'Status', sort: 'Sort' } as Record<string, string>)[key] ?? key}: ${value}`,
          )
          .join(' | ') || 'None'}
        . Search matches title or description; dates are UTC with an exclusive
        end boundary.
      </p>
      {query.isPending ? (
        <Spinner label="Loading work queue" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.content.length ? (
            <Card className="operations-table-wrap">
              <table className="operations-table">
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Issue &amp; Location</th>
                    <th>Category</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Updated</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.content.map((request) => (
                    <tr key={request.id}>
                      <td data-label="Request">
                        <span className="request-id">#{request.id}</span>
                      </td>
                      <td data-label="Issue & Location">
                        <strong>{request.title}</strong>
                        <small>
                          {request.building.name} ·{' '}
                          {request.room?.name ||
                            request.room?.code ||
                            'Building-wide'}
                        </small>
                      </td>
                      <td data-label="Category">{request.category.name}</td>
                      <td data-label="Priority">
                        {readable(request.priority)}
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={request.status} />
                      </td>
                      <td data-label="Updated">
                        {dateTime(request.updatedAt)}
                      </td>
                      <td>
                        <Button variant="outline" asChild>
                          <Link to={`/${role}/requests/${request.id}`}>
                            {role === 'admin' ? 'Review request' : 'Open task'}
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <EmptyState title="No matching requests">
              Try another filter or check again when new work arrives.
            </EmptyState>
          )}
          <Pagination
            {...query.data}
            pending={query.isFetching}
            onChange={(next) => {
              const updated = new URLSearchParams(params);
              updated.set('page', String(next));
              setParams(updated);
            }}
          />
        </>
      )}
    </>
  );
}
