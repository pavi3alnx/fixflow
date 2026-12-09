import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth/components/auth-provider';
import { authApi } from '../features/auth/api/auth-api';
import { api, ApiError, session } from '../services/api-client';
import {
  AnalyticsDashboard,
  duration,
} from '../features/analytics/components/analytics-dashboard';
import {
  analyticsApi,
  type Analytics,
} from '../features/analytics/api/analytics-api';
import {
  filterError,
  period,
} from '../features/analytics/components/analytics-filters';
import {
  BarChart,
  TrendChart,
} from '../features/analytics/components/analytics-charts';
import { OperationDialog } from '../features/requests/components/operation-dialog';
import { useRefreshOperations } from '../features/requests/hooks/use-operations';
import { requestsApi } from '../features/requests/api/requests-api';
import { reporter, building, category, page } from './reporter-fixtures';
import { analyticsFixture } from './analytics-fixtures';
let cache: QueryClient;
function Location() {
  return <output aria-label="Current route">{useLocation().search}</output>;
}
function view(node = <AnalyticsDashboard />, path = '/reporter/analytics') {
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={cache}>
        <AuthProvider>
          {node}
          <Location />
        </AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  session.setToken('analytics-test-token');
  vi.spyOn(authApi, 'me').mockResolvedValue(reporter);
  vi.spyOn(analyticsApi, 'dashboard').mockImplementation(
    async (filters, scope) => analyticsFixture(scope, filters),
  );
  vi.spyOn(requestsApi, 'catalog').mockImplementation(
    async (resource) =>
      page(resource === 'buildings' ? [building] : [category]) as never,
  );
});
afterEach(() => {
  cache?.clear();
  session.setToken(null);
  vi.restoreAllMocks();
});
it.each(['REPORTER', 'TECHNICIAN', 'ADMIN'] as const)(
  'renders correct scoped analytics for %s',
  async (role) => {
    vi.mocked(authApi.me).mockResolvedValue({ ...reporter, role });
    view();
    const link = await screen.findByRole('link', {
      name:
        role === 'TECHNICIAN' ? 'Current assignments' : 'Requests submitted',
    });
    expect(within(link.parentElement!).getByText('24')).toBeInTheDocument();
    expect(analyticsApi.dashboard).toHaveBeenCalledWith(
      expect.any(Object),
      role,
      expect.any(AbortSignal),
    );
    expect(
      screen.getByRole('table', {
        name: 'Current request statuses, exact counts',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Current technician workload' }),
    ).toBe(
      role === 'ADMIN'
        ? screen.getByRole('heading', { name: 'Current technician workload' })
        : null,
    );
    if (role === 'TECHNICIAN')
      expect(
        screen.queryByText('Mean time to first resolution'),
      ).not.toBeInTheDocument();
  },
);
it('provides exact table alternatives and descriptive accessible trend image', async () => {
  view();
  expect(
    await screen.findByRole('img', {
      name: /Submitted requests versus completed repairs/,
    }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByText(/View daily data table/));
  expect(
    screen.getByRole('table', { name: 'Daily events, UTC' }),
  ).toBeVisible();
  expect(
    screen.getByRole('table', { name: 'Requests by category, exact counts' }),
  ).toHaveTextContent('Electrical');
});
it('uses real filter parameters, preserves reference filters and updates URL', async () => {
  const user = view();
  await screen.findByRole('link', { name: 'Requests submitted' });
  await user.selectOptions(screen.getByLabelText('Building'), '10');
  await user.click(
    screen.getByRole('button', { name: 'Apply analytics filters' }),
  );
  await waitFor(() =>
    expect(analyticsApi.dashboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ buildingId: 10 }),
      'REPORTER',
      expect.any(AbortSignal),
    ),
  );
  await user.click(screen.getByRole('button', { name: 'Last 7 days' }));
  await waitFor(() =>
    expect(analyticsApi.dashboard).toHaveBeenLastCalledWith(
      { ...period(7), buildingId: 10 },
      'REPORTER',
      expect.any(AbortSignal),
    ),
  );
  expect(screen.getByLabelText('Current route')).toHaveTextContent(
    'a_building=10',
  );
  await user.click(screen.getByRole('button', { name: 'Reset analytics' }));
  await waitFor(() =>
    expect(analyticsApi.dashboard).toHaveBeenLastCalledWith(
      period(),
      'REPORTER',
      expect.any(AbortSignal),
    ),
  );
});
it('puts matching creation and reference filters on actionable card links', async () => {
  view(
    undefined,
    '/reporter/analytics?a_from=2026-11-01&a_to=2026-11-03&a_building=10',
  );
  const link = await screen.findByRole('link', {
    name: 'Awaiting verification',
  });
  const url = new URL(link.getAttribute('href')!, 'http://test');
  expect(url.pathname).toBe('/reporter/requests');
  expect(url.searchParams.get('status')).toBe('OPEN');
  expect(url.searchParams.get('submittedFrom')).toBe('2026-11-01T00:00:00Z');
  expect(url.searchParams.get('submittedTo')).toBe('2026-11-04T00:00:00.000Z');
  expect(url.searchParams.get('buildingId')).toBe('10');
  expect(
    screen.queryByRole('link', { name: 'Outstanding urgent' }),
  ).not.toBeInTheDocument();
});
it('does not hide old technician workload behind creation-date drill-down', async () => {
  vi.mocked(authApi.me).mockResolvedValue({ ...reporter, role: 'TECHNICIAN' });
  view();
  const link = await screen.findByRole('link', { name: 'Current assignments' });
  expect(link.getAttribute('href')).not.toContain('submittedFrom');
  expect(
    screen.getByText(/Your current workload \(all ages\)/),
  ).toBeInTheDocument();
});
it('rejects invalid URL dates without sending an analytics query and resets safely', async () => {
  const user = view(
    undefined,
    '/reporter/analytics?a_from=2026-11-03&a_to=2026-11-01',
  );
  await screen.findByRole('button', { name: 'Reset reporting period' });
  expect(analyticsApi.dashboard).not.toHaveBeenCalled();
  await user.click(
    screen.getByRole('button', { name: 'Reset reporting period' }),
  );
  await screen.findByRole('link', { name: 'Requests submitted' });
  expect(analyticsApi.dashboard).toHaveBeenCalledTimes(1);
});
it('handles loading and does not invent metric values', async () => {
  vi.mocked(analyticsApi.dashboard).mockReturnValue(new Promise(() => {}));
  view();
  expect(await screen.findByText('Loading analytics')).toBeInTheDocument();
  expect(screen.queryByText('24')).not.toBeInTheDocument();
});
it.each([403, 404, 503])(
  'shows a safe retry state for API failure %s',
  async (status) => {
    vi.mocked(analyticsApi.dashboard).mockRejectedValueOnce(
      new ApiError('Analytics temporarily unavailable', status),
    );
    const user = view();
    await screen.findByRole('button', { name: 'Try again' });
    expect(
      screen.queryByRole('table', {
        name: 'Current request statuses, exact counts',
      }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('link', { name: 'Requests submitted' }),
    ).toBeInTheDocument();
  },
);
it('hides stale metrics after a failed refresh and labels in-progress refresh', async () => {
  const user = view();
  await screen.findByRole('link', { name: 'Requests submitted' });
  let reject!: (reason: Error) => void;
  vi.mocked(analyticsApi.dashboard).mockReturnValueOnce(
    new Promise((_, fail) => {
      reject = fail;
    }),
  );
  await user.click(screen.getByRole('button', { name: 'Refresh analytics' }));
  expect(await screen.findByText(/Refreshing analytics/)).toBeInTheDocument();
  await act(async () => reject(new ApiError('Refresh failed')));
  expect(await screen.findByText('Refresh failed')).toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: 'Requests submitted' }),
  ).not.toBeInTheDocument();
});
it('invalidates analytics after an operations mutation', async () => {
  function Refresh() {
    const refresh = useRefreshOperations();
    return (
      <>
        <button onClick={() => void refresh()}>Saved operation</button>
        <AnalyticsDashboard />
      </>
    );
  }
  const user = view(<Refresh />);
  await screen.findByRole('link', { name: 'Requests submitted' });
  await user.click(screen.getByRole('button', { name: 'Saved operation' }));
  await waitFor(() => expect(analyticsApi.dashboard).toHaveBeenCalledTimes(2));
});
it('clears sensitive analytics and aborts query state on session expiry', async () => {
  view();
  await screen.findByRole('link', { name: 'Requests submitted' });
  act(() => session.expire());
  await waitFor(() =>
    expect(
      cache
        .getQueryCache()
        .findAll({ queryKey: ['analytics'] })
        .filter((query) => query.state.data !== undefined),
    ).toHaveLength(0),
  );
  expect(
    screen.queryByRole('link', { name: 'Requests submitted' }),
  ).not.toBeInTheDocument();
});
it('renders honest empty chart and duration states', () => {
  view(
    <>
      <BarChart
        title="No category data"
        description="Actual counts"
        rows={[]}
      />
      <TrendChart
        rows={[{ date: '2026-11-01', created: 0, completed: 0 }]}
        technician={false}
      />
    </>,
  );
  expect(screen.getByText('No matching records')).toBeInTheDocument();
  expect(screen.getByText('No activity in this period')).toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(duration(null)).toBe('Not enough data');
  expect(duration(0)).toBe('0.0 sec');
});
it('traps and restores keyboard focus in existing operation dialogs', async () => {
  const user = view(
    <OperationDialog
      label="Review filter notes"
      description="Keyboard review"
      onSubmit={async () => {}}
    />,
  );
  const trigger = screen.getByRole('button', { name: 'Review filter notes' });
  trigger.focus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  await user.keyboard('{Escape}');
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  expect(trigger).toHaveFocus();
});
it.each([
  { from: '2026-11-01', to: '2026-10-01' },
  { from: '2026-01-01', to: '2026-11-01' },
  { from: '2026-02-30', to: '2026-03-01' },
  { from: '2999-01-01', to: '2999-01-02' },
  { from: '2026-11-01', to: '2026-11-03', buildingId: -2 },
])('validates reporting bounds %j', (value) =>
  expect(filterError(value)).not.toBe(''),
);
it('calls the authenticated API with exact UTC dates and validates response scope', async () => {
  vi.mocked(analyticsApi.dashboard).mockRestore();
  const filters = { from: '2026-11-01', to: '2026-11-03' };
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: analyticsFixture('REPORTER', filters) });
  const signal = new AbortController().signal;
  await expect(
    analyticsApi.dashboard(filters, 'REPORTER', signal),
  ).resolves.toHaveProperty('scope', 'REPORTER');
  expect(get).toHaveBeenCalledWith('/api/analytics/dashboard', {
    params: filters,
    signal,
  });
  await expect(
    analyticsApi.dashboard(filters, 'ADMIN', signal),
  ).rejects.toThrow('incomplete or invalid');
});
it.each([
  'partial',
  'duplicate-status',
  'wrong-total',
  'missing-day',
  'bad-duration',
] as const)(
  'rejects %s response instead of fabricating missing metrics',
  async (kind) => {
    vi.mocked(analyticsApi.dashboard).mockRestore();
    const filters = { from: '2026-11-01', to: '2026-11-03' };
    const data: Analytics = analyticsFixture('REPORTER', filters);
    if (kind === 'duplicate-status') data.statuses[1] = data.statuses[0];
    if (kind === 'wrong-total') data.summary.totalRequests = 999;
    if (kind === 'missing-day') data.trends.pop();
    if (kind === 'bad-duration') data.resolutions.repairSeconds = null;
    vi.spyOn(api, 'get').mockResolvedValue({
      data: kind === 'partial' ? { scope: 'REPORTER' } : data,
    });
    await expect(analyticsApi.dashboard(filters, 'REPORTER')).rejects.toThrow(
      /analytics response/,
    );
  },
);
