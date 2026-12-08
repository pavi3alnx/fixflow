import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import {
  PageHeading,
  Pagination,
  QueryError,
} from '../../requests/components/request-ui';
import {
  OperationDialog,
  type OperationField,
} from '../../requests/components/operation-dialog';
import type { CatalogRecord } from '../../requests/types/operations';
import { adminApi } from '../api/admin-api';
export function CatalogPage({ categories = false }: { categories?: boolean }) {
  const [params, setParams] = useSearchParams();
  const resource = categories
    ? 'categories'
    : params.get('resource') === 'rooms'
      ? 'rooms'
      : 'buildings';
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [active, setActive] = useState('');
  const [sort, setSort] = useState('code,asc');
  const buildingId = Number(params.get('buildingId')) || undefined;
  const query = useQuery({
    queryKey: [
      'catalog',
      'admin',
      resource,
      page,
      term,
      active,
      sort,
      buildingId,
    ],
    queryFn: ({ signal }) =>
      adminApi.catalog(
        resource,
        {
          page,
          size: 10,
          search: term,
          sort,
          ...(active ? { active: active === 'true' } : {}),
          ...(resource === 'rooms' && buildingId ? { buildingId } : {}),
        },
        signal,
      ),
  });
  return (
    <>
      <PageHeading
        title={categories ? 'Categories' : 'Buildings & Rooms'}
        description="Manage reference data without deleting history. Deactivation preserves existing maintenance references."
      />
      <div className="reporter-actions filter-tabs">
        {!categories && (
          <>
            <Button
              variant={resource === 'buildings' ? 'primary' : 'outline'}
              onClick={() => {
                setParams({ resource: 'buildings' });
                setPage(0);
              }}
            >
              Buildings
            </Button>
            <Button
              variant={resource === 'rooms' ? 'primary' : 'outline'}
              onClick={() => {
                setParams({ resource: 'rooms' });
                setPage(0);
              }}
            >
              Rooms
            </Button>
          </>
        )}
        <CatalogForm resource={resource} buildingId={buildingId} />
      </div>
      <Card className="request-filters">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setTerm(search.trim());
            setPage(0);
          }}
        >
          <label htmlFor="catalog-search">Search code or name</label>
          <div className="reporter-actions">
            <Input
              id="catalog-search"
              maxLength={100}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button>Search</Button>
            <label>
              Catalog state
              <select
                className="input"
                value={active}
                onChange={(e) => {
                  setActive(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All states</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>
            <label>
              Sort by
              <select
                className="input"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(0);
                }}
              >
                {['code,asc', 'name,asc', 'id,desc', 'active,desc'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                setSearch('');
                setTerm('');
                setActive('');
                setSort('code,asc');
                setPage(0);
                setParams({ resource });
              }}
            >
              Clear filters
            </Button>
          </div>
        </form>
        {buildingId && resource === 'rooms' && (
          <p>Filtered to building #{buildingId}.</p>
        )}
      </Card>
      {query.isPending ? (
        <Spinner label={`Loading ${resource}`} />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.content.length ? (
            <Card className="operations-table-wrap">
              <table className="operations-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Description</th>
                    <th>State</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.content.map((item) => (
                    <tr key={item.id}>
                      <td data-label="Code">
                        <span className="request-id">{item.code}</span>
                        {item.buildingId && (
                          <small>Building #{item.buildingId}</small>
                        )}
                      </td>
                      <td data-label="Name">{item.name || '—'}</td>
                      <td data-label="Description" className="plain-text">
                        {item.description || '—'}
                      </td>
                      <td data-label="State">
                        {item.active ? 'Active' : 'Inactive'}
                        {item.available === false && item.active && (
                          <small>Parent building unavailable</small>
                        )}
                      </td>
                      <td>
                        <div className="reporter-actions">
                          <CatalogForm
                            key={`${item.id}:${item.active}`}
                            resource={resource}
                            item={item}
                          />
                          {resource === 'buildings' && (
                            <Link
                              to={`/admin/locations?resource=rooms&buildingId=${item.id}`}
                            >
                              View rooms
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <EmptyState title={`No ${resource} found`}>
              Adjust your filters or create a reference record.
            </EmptyState>
          )}
          <Pagination {...query.data} onChange={setPage} />
        </>
      )}
    </>
  );
}
function CatalogForm({
  resource,
  item,
  buildingId,
}: {
  resource: string;
  item?: CatalogRecord;
  buildingId?: number;
}) {
  const buildings = useInfiniteQuery({
    queryKey: ['catalog', 'room-parent-options'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      adminApi.catalog(
        'buildings',
        { page: pageParam, size: 100, active: true },
        signal,
      ),
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
    enabled: resource === 'rooms' && !item,
  });
  const room = resource === 'rooms';
  const singular =
    resource === 'categories' ? 'Category' : room ? 'Room' : 'Building';
  const fields: OperationField[] = [
    {
      name: 'code',
      label: 'Code',
      maxLength: 50,
      hint:
        resource === 'categories' && item
          ? 'Category codes cannot be changed.'
          : undefined,
      disabled: resource === 'categories' && !!item,
    },
    {
      name: 'name',
      label: room ? 'Room name (optional)' : 'Name',
      maxLength: resource === 'categories' ? 100 : 150,
    },
    {
      name: 'description',
      label: 'Description (optional)',
      type: 'textarea',
      maxLength: 5000,
    },
    {
      name: 'active',
      label: 'Active',
      type: 'select',
      options: [
        { value: 'true', label: 'Active' },
        { value: 'false', label: 'Inactive — deactivate record' },
      ],
    },
  ];
  if (room && !item)
    fields.unshift({
      name: 'buildingId',
      label: 'Parent building',
      type: 'select',
      options: [
        { value: '0', label: 'Select active building' },
        ...(buildings.data?.pages.flatMap((p) => p.content) ?? []).map((b) => ({
          value: String(b.id),
          label: `${b.name} (${b.code})`,
        })),
      ],
    });
  const schema = z.object({
    code:
      item && resource === 'categories'
        ? z.string().optional()
        : z.string().trim().min(1).max(50),
    name: room
      ? z.string().trim().max(150)
      : z
          .string()
          .trim()
          .min(1)
          .max(resource === 'categories' ? 100 : 150),
    description: z.string().trim().max(5000),
    active: z.enum(['true', 'false']),
    ...(room && !item
      ? {
          buildingId: z.coerce
            .number()
            .int()
            .positive('Select an active building.'),
        }
      : {}),
  });
  return (
    <OperationDialog
      label={item ? `Edit ${singular} ${item.code}` : `Add ${singular}`}
      description={`Save the complete editable ${singular.toLowerCase()} record. Selecting Inactive deactivates it after this confirmation; it never deletes historical requests.${room && item ? ' The parent building is immutable.' : ''}`}
      fields={fields}
      initial={{
        code: item?.code ?? '',
        name: item?.name ?? '',
        description: item?.description ?? '',
        active: String(item?.active ?? true),
        buildingId: String(item?.buildingId ?? buildingId ?? 0),
      }}
      schema={schema}
      onSubmit={(values) =>
        adminApi.saveCatalog(resource, item?.id, {
          code: item && resource === 'categories' ? item.code : values.code,
          name: values.name || null,
          description: values.description || null,
          active: values.active === 'true',
          ...(room
            ? { buildingId: item?.buildingId ?? values.buildingId }
            : {}),
        })
      }
    >
      {room && !item && (
        <>
          {buildings.isError && (
            <QueryError
              error={buildings.error}
              retry={() => void buildings.refetch()}
            />
          )}{' '}
          {buildings.hasNextPage && (
            <Button
              type="button"
              variant="ghost"
              disabled={buildings.isFetchingNextPage}
              onClick={() => void buildings.fetchNextPage()}
            >
              Load more parent buildings
            </Button>
          )}
        </>
      )}
    </OperationDialog>
  );
}
