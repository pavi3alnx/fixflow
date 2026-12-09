import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Alert, Card, Spinner } from '../../../components/ui/feedback';
import { useAuth } from '../../auth/hooks/auth-context';
import { roleHomes } from '../../../routes/paths';
import {
  dateTime,
  QueryError,
  readable,
} from '../../requests/components/request-ui';
import { analyticsApi, type AnalyticsFilters } from '../api/analytics-api';
import { AnalyticsFilterForm, filterError, period } from './analytics-filters';
import { BarChart, TrendChart } from './analytics-charts';

export function duration(seconds: number | null) {
  if (seconds === null) return 'Not enough data';
  if (seconds < 60) return `${seconds.toFixed(1)} sec`;
  if (seconds < 3600) return `${(seconds / 60).toFixed(1)} min`;
  return `${(seconds / 3600).toFixed(1)} hr`;
}
export function AnalyticsDashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const defaults = period();
  const filters: AnalyticsFilters = {
    from: params.get('a_from') ?? defaults.from,
    to: params.get('a_to') ?? defaults.to,
    ...(params.has('a_building')
      ? { buildingId: Number(params.get('a_building')) }
      : {}),
    ...(params.has('a_category')
      ? { categoryId: Number(params.get('a_category')) }
      : {}),
  };
  const invalid = filterError(filters);
  const query = useQuery({
    queryKey: ['analytics', user?.role, filters],
    queryFn: ({ signal }) =>
      analyticsApi.dashboard(filters, user!.role, signal),
    enabled: !!user && !invalid,
  });
  function apply(next: AnalyticsFilters) {
    const values = new URLSearchParams(params);
    ['a_from', 'a_to', 'a_building', 'a_category'].forEach((key) =>
      values.delete(key),
    );
    values.set('a_from', next.from);
    values.set('a_to', next.to);
    if (next.buildingId) values.set('a_building', String(next.buildingId));
    if (next.categoryId) values.set('a_category', String(next.categoryId));
    setParams(values);
  }
  if (!user) return null;
  const technician = user.role === 'TECHNICIAN';
  const data = query.data;
  const base = roleHomes[user.role];
  function requestLink(status?: string) {
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (!technician) {
      p.set('submittedFrom', filters.from + 'T00:00:00Z');
      const until = new Date(filters.to + 'T00:00:00Z');
      until.setUTCDate(until.getUTCDate() + 1);
      p.set('submittedTo', until.toISOString());
    }
    if (filters.buildingId) p.set('buildingId', String(filters.buildingId));
    if (filters.categoryId) p.set('categoryId', String(filters.categoryId));
    return base + '/requests?' + p.toString();
  }
  return (
    <section className="analytics-section" aria-label="Maintenance analytics">
      <div className="section-heading">
        <h2>Maintenance analytics</h2>
        <Button
          variant="outline"
          disabled={query.isFetching || !!invalid}
          onClick={() => void query.refetch()}
        >
          Refresh analytics
        </Button>
      </div>
      <AnalyticsFilterForm
        key={params.toString()}
        value={filters}
        onApply={apply}
      />
      {invalid ? (
        <Alert>
          {invalid}
          <Button variant="outline" onClick={() => apply(period())}>
            Reset reporting period
          </Button>
        </Alert>
      ) : query.isPending ? (
        <Spinner label="Loading analytics" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        data && (
          <div aria-busy={query.isFetching}>
            <p className="analytics-context" role="status">
              {query.isFetching ? 'Refreshing analytics… ' : ''}
              {data.from} through {data.to} · UTC ·{' '}
              {technician
                ? 'Your current workload (all ages) and your completed episodes in this period.'
                : user.role === 'REPORTER'
                  ? 'Only your requests and repairs. Request totals use creation dates; repairs use completion dates.'
                  : 'Campus-wide request cohorts and completed repair episodes.'}{' '}
              Generated {dateTime(data.generatedAt)}.
            </p>
            <div className="analytics-metrics">
              {[
                {
                  label: technician
                    ? 'Current assignments'
                    : 'Requests submitted',
                  value: data.summary.totalRequests,
                  href: requestLink(),
                },
                {
                  label: 'Outstanding repair work',
                  value: data.summary.outstanding,
                },
                {
                  label: 'Outstanding urgent',
                  value: data.summary.outstandingUrgent,
                },
                {
                  label: 'Completed repair episodes',
                  value: data.resolutions.completedRepairs,
                },
                ...(technician
                  ? [
                      {
                        label: 'Awaiting acceptance',
                        value: data.summary.pendingAcceptance,
                      },
                      {
                        label: 'In progress',
                        value: data.statuses.find(
                          (s) => s.key === 'IN_PROGRESS',
                        )!.count,
                        href: requestLink('IN_PROGRESS'),
                      },
                      {
                        label: 'On hold',
                        value: data.statuses.find((s) => s.key === 'ON_HOLD')!
                          .count,
                        href: requestLink('ON_HOLD'),
                      },
                    ]
                  : [
                      ...(user.role === 'ADMIN'
                        ? [
                            {
                              label: 'Active maintenance work',
                              value: data.summary.activeWork,
                            },
                          ]
                        : []),
                      {
                        label: 'Awaiting verification',
                        value: data.summary.awaitingVerification,
                        href: requestLink('OPEN'),
                      },
                      {
                        label: 'Awaiting assignment',
                        value: data.summary.awaitingAssignment,
                        href: requestLink('VERIFIED'),
                      },
                      {
                        label: 'Resolved, awaiting confirmation',
                        value: data.summary.resolved,
                        href: requestLink('RESOLVED'),
                      },
                      {
                        label: 'Confirmed, awaiting closure',
                        value: data.summary.confirmed,
                        href: requestLink('CONFIRMED'),
                      },
                      {
                        label: 'Closed requests',
                        value: data.summary.closed,
                        href: requestLink('CLOSED'),
                      },
                    ]),
              ].map((metric) => (
                <Card className="summary-card" key={metric.label}>
                  {metric.href ? (
                    <Link to={metric.href}>{metric.label}</Link>
                  ) : (
                    <span>{metric.label}</span>
                  )}
                  <strong>{metric.value.toLocaleString()}</strong>
                </Card>
              ))}
            </div>
            <div className="analytics-duration-grid">
              <Card className="summary-card">
                <span>Mean elapsed repair duration</span>
                <strong>{duration(data.resolutions.repairSeconds)}</strong>
                <small>
                  Start to completion, including holds ·{' '}
                  {data.resolutions.repairSamples} valid episodes
                </small>
              </Card>
              {!technician && (
                <Card className="summary-card">
                  <span>Mean time to first resolution</span>
                  <strong>
                    {duration(data.resolutions.firstResolutionSeconds)}
                  </strong>
                  <small>
                    Request creation to first-ever completed repair ·{' '}
                    {data.resolutions.firstResolutionSamples} requests first
                    resolved in this period
                  </small>
                </Card>
              )}
            </div>
            <div className="analytics-chart-grid">
              <TrendChart rows={data.trends} technician={technician} />
              <BarChart
                title="Current request statuses"
                description={
                  technician
                    ? 'All current own assignments, regardless of creation date.'
                    : 'Current statuses of requests created in this period.'
                }
                rows={data.statuses.map((row) => ({
                  key: row.key,
                  label: readable(row.key),
                  count: row.count,
                }))}
              />
              <BarChart
                title="Requests by category"
                description="Persisted category identity, including renamed and inactive references. Top 20 plus combined remainder."
                rows={data.categories.map((row) => ({
                  key: row.code + '-' + row.id,
                  label:
                    row.id === null
                      ? row.name
                      : row.name + ' (' + row.code + ')',
                  count: row.count,
                }))}
              />
              <BarChart
                title="Requests by building"
                description="Persisted building identity, including inactive buildings. Top 20 plus combined remainder."
                rows={data.buildings.map((row) => ({
                  key: row.code + '-' + row.id,
                  label:
                    row.id === null
                      ? row.name
                      : row.name + ' (' + row.code + ')',
                  count: row.count,
                }))}
              />
              {user.role === 'ADMIN' && (
                <BarChart
                  title="Current technician workload"
                  description={`All creation dates, reference filters applied. Top ${data.workload.length} of ${data.workload[0]?.totalTechnicians ?? 0} technicians with current assignments. Full details remain in the technician directory.`}
                  rows={data.workload.map((row) => ({
                    key: String(row.technicianId),
                    label: row.name,
                    count: row.total,
                  }))}
                />
              )}
            </div>
            <details className="analytics-definitions">
              <summary>How these metrics are calculated</summary>
              <p>
                Outstanding means Open, Verified, Assigned, In progress, On hold
                or Reopened. Resolved awaits confirmation; Confirmed, Closed and
                Rejected are excluded. Urgent uses official priority. Completed
                repairs count resolved assignment episodes, including separate
                reopened cycles, not closed requests. Means are arithmetic
                averages of valid timestamp pairs; no completed population means
                no duration estimate. Request first-resolution and technician
                repair duration use different starting points. No private notes
                or historical request access are granted by these aggregates.
              </p>
            </details>
          </div>
        )
      )}
    </section>
  );
}
