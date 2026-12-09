import { useId, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Alert, Card } from '../../../components/ui/feedback';
import { useCatalog } from '../../requests/hooks/use-requests';
import { QueryError } from '../../requests/components/request-ui';
import type { AnalyticsFilters } from '../api/analytics-api';

export function period(days = 30): AnalyticsFilters {
  const to = new Date();
  const from = new Date(
    Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()),
  );
  from.setUTCDate(from.getUTCDate() - days + 1);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}
export function filterError(value: AnalyticsFilters) {
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const start = Date.parse(value.from + 'T00:00:00Z'),
    end = Date.parse(value.to + 'T00:00:00Z');
  if (
    !date.test(value.from) ||
    !date.test(value.to) ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    new Date(start).toISOString().slice(0, 10) !== value.from ||
    new Date(end).toISOString().slice(0, 10) !== value.to ||
    end < start ||
    (end - start) / 86400000 >= 90 ||
    value.to > period().to
  )
    return 'Choose 1–90 ordered UTC dates, ending no later than today.';
  if (
    [value.buildingId, value.categoryId].some(
      (id) => id !== undefined && (!Number.isSafeInteger(id) || id <= 0),
    )
  )
    return 'Choose valid building and category filters.';
  return '';
}
function ReferenceSelect({
  kind,
  value,
  onChange,
}: {
  kind: 'buildings' | 'categories';
  value?: number;
  onChange: (value?: number) => void;
}) {
  const id = useId();
  const query = useCatalog(kind);
  const records = query.data?.pages.flatMap((page) => page.content) ?? [];
  return (
    <div className="analytics-reference-filter">
      <label htmlFor={id}>
        {kind === 'buildings' ? 'Building' : 'Category'}
      </label>
      <select
        id={id}
        className="input"
        value={value ?? ''}
        onChange={(e) =>
          onChange(e.target.value ? Number(e.target.value) : undefined)
        }
      >
        <option value="">All {kind}</option>
        {value && !records.some((r) => r.id === value) && (
          <option value={value}>
            Selected reference #{value} (historical or not loaded)
          </option>
        )}
        {records.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name || r.code} ({r.code})
          </option>
        ))}
      </select>
      {query.isFetching && <small role="status">Loading options…</small>}
      {query.isError && (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      )}{' '}
      {query.hasNextPage && (
        <Button
          type="button"
          variant="ghost"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          More {kind}
        </Button>
      )}
    </div>
  );
}
export function AnalyticsFilterForm({
  value,
  onApply,
}: {
  value: AnalyticsFilters;
  onApply: (value: AnalyticsFilters) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  return (
    <Card className="analytics-filters">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const problem = filterError(draft);
          setError(problem);
          if (!problem) onApply(draft);
        }}
      >
        <div className="analytics-filter-grid">
          <label>
            From (UTC)
            <Input
              type="date"
              required
              value={draft.from}
              max={period().to}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            Through (UTC, inclusive)
            <Input
              type="date"
              required
              value={draft.to}
              max={period().to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <ReferenceSelect
            kind="buildings"
            value={draft.buildingId}
            onChange={(id) => setDraft({ ...draft, buildingId: id })}
          />
          <ReferenceSelect
            kind="categories"
            value={draft.categoryId}
            onChange={(id) => setDraft({ ...draft, categoryId: id })}
          />
        </div>
        <div className="reporter-actions">
          {[7, 30, 90].map((days) => (
            <Button
              key={days}
              type="button"
              variant="outline"
              onClick={() => {
                const next = { ...draft, ...period(days) };
                setDraft(next);
                setError('');
                onApply(next);
              }}
            >
              Last {days} days
            </Button>
          ))}
          <Button type="submit">Apply analytics filters</Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              const next = period();
              setDraft(next);
              setError('');
              onApply(next);
            }}
          >
            Reset analytics
          </Button>
        </div>
        {error && <Alert>{error}</Alert>}
        <p className="hint">
          UTC dates include both endpoints. Reference filters include historical
          records. Available options list active catalog records; selected
          historical IDs remain visible.
        </p>
      </form>
    </Card>
  );
}
