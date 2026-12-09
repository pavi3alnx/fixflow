import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import { useRequests } from '../../requests/hooks/use-requests';
import { priorities, statuses } from '../../requests/types';
import { CatalogSelect } from '../../requests/components/catalog-select';
import {
  PageHeading,
  Pagination,
  QueryError,
  readable,
  RequestCard,
} from '../../requests/components/request-ui';
export function MyRequestsPage() {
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
  const status = statuses.find((s) => s === params.get('status')) ?? '';
  const priority = priorities.find((s) => s === params.get('priority')) ?? '';
  const sorts = [
    'updatedAt,desc',
    'createdAt,desc',
    'createdAt,asc',
    'title,asc',
  ];
  const sort = sorts.find((s) => s === params.get('sort')) ?? sorts[0];
  const buildingId = positive(params.get('buildingId'));
  const categoryId = positive(params.get('categoryId'));
  const query = useRequests({
    page,
    size: 10,
    submittedFrom: params.get('submittedFrom') || undefined,
    submittedTo: params.get('submittedTo') || undefined,
    search: params.get('search')?.slice(0, 100) ?? '',
    status: status || undefined,
    priority: priority || undefined,
    buildingId,
    categoryId,
    sort,
  });
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  return (
    <>
      <PageHeading
        title="My Requests"
        description="Search, filter and follow the maintenance requests you submitted."
      >
        <Button asChild>
          <Link to="/reporter/requests/new">Report an Issue</Link>
        </Button>
      </PageHeading>
      <Card className="request-filters">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            filter('search', search.trim());
          }}
          className="request-search"
        >
          <label htmlFor="request-search">Search title or description</label>
          <div className="reporter-actions">
            <Input
              id="request-search"
              maxLength={100}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a maintenance request"
            />
            <Button type="submit">Search</Button>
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
              onChange={(e) => filter('status', e.target.value)}
            >
              <option value="">All statuses</option>
              {statuses.map((s) => (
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
              value={priority}
              onChange={(e) => filter('priority', e.target.value)}
            >
              <option value="">All priorities</option>
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {readable(p)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <label htmlFor="filter-building">Building</label>
            <CatalogSelect
              id="filter-building"
              resource="buildings"
              value={buildingId ?? null}
              onChange={(id) => filter('buildingId', id ? String(id) : '')}
            />
          </div>
          <div>
            <label htmlFor="filter-category">Category</label>
            <CatalogSelect
              id="filter-category"
              resource="categories"
              value={categoryId ?? null}
              onChange={(id) => filter('categoryId', id ? String(id) : '')}
            />
          </div>
          <label>
            Sort by
            <select
              className="input"
              value={sort}
              onChange={(e) => filter('sort', e.target.value)}
            >
              {[
                'Recently updated',
                'Newest submitted',
                'Oldest submitted',
                'Title A–Z',
              ].map((label, i) => (
                <option key={label} value={sorts[i]}>
                  {label}
                </option>
              ))}
            </select>
          </label>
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
        <Spinner label="Loading requests" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <div className="section-heading">
            <h2>Your requests</h2>
            <span>{query.data.totalElements} results</span>
          </div>
          {query.data.content.length ? (
            <div className="request-stack">
              {query.data.content.map((request) => (
                <RequestCard key={request.id} request={request} />
              ))}
            </div>
          ) : (
            <EmptyState title="No matching requests">
              Try clearing your filters or submit your first maintenance report.
            </EmptyState>
          )}
          <Pagination
            page={page}
            totalPages={query.data.totalPages}
            totalElements={query.data.totalElements}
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
function positive(value: string | null) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}
