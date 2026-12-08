import { Button } from '../../../components/ui/button';
import { useCatalog } from '../hooks/use-requests';
import type { Room } from '../types';
import { QueryError } from './request-ui';
export function CatalogSelect({
  resource,
  buildingId,
  value,
  onChange,
  id,
  invalid,
  describedBy,
  existing,
}: {
  resource: 'buildings' | 'rooms' | 'categories';
  buildingId?: number;
  value: number | null;
  onChange: (id: number) => void;
  id: string;
  invalid?: boolean;
  describedBy?: string;
  existing?: { id: number; active: boolean; name: string | null; code: string };
}) {
  const query = useCatalog<Room>(resource, buildingId);
  const options =
    query.data?.pages
      .flatMap((p) => p.content)
      .filter(
        (option) => option.active && (resource !== 'rooms' || option.available),
      ) ?? [];
  if (
    existing?.active &&
    existing.id === value &&
    !options.some((option) => option.id === existing.id)
  )
    options.unshift({
      ...existing,
      buildingId: buildingId ?? 0,
      available: true,
    });
  return (
    <>
      <select
        className="input"
        id={id}
        value={value ?? 0}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={resource === 'rooms' && !buildingId}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      >
        <option value={0}>
          {resource === 'rooms'
            ? 'Building-wide · No room'
            : `Select ${resource === 'buildings' ? 'a building' : 'a category'}`}
        </option>
        {existing && !existing.active && (
          <option value={existing.id} disabled>
            Inactive selection — choose a replacement
          </option>
        )}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name || option.code} ({option.code})
          </option>
        ))}
      </select>
      {query.isFetching && <small role="status">Loading {resource}…</small>}
      {query.isError && (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      )}
      {query.hasNextPage && (
        <Button
          variant="ghost"
          type="button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Load more {resource}
        </Button>
      )}
    </>
  );
}
