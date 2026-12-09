import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsApi } from '../features/analytics/api/analytics-api';
import { analyticsFixture } from './analytics-fixtures';
import { App } from '../app/app';
import { AuthProvider } from '../features/auth/components/auth-provider';
import { authApi } from '../features/auth/api/auth-api';
import { ApiError, session } from '../services/api-client';
import { requestsApi } from '../features/requests/api/requests-api';
import { notificationsApi } from '../features/notifications/api/notifications-api';
import {
  type MaintenanceRequest,
  type Reference,
} from '../features/requests/types';
import { requestSchema } from '../features/requests/schemas/request-schema';
import {
  attachment,
  building,
  category,
  notification,
  otherBuilding,
  page,
  reporter,
  request,
  room,
  reporterWork,
  resolutionEpisode,
} from './reporter-fixtures';

let cache: QueryClient;
function renderApp(path = '/reporter') {
  cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={cache}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  session.setToken('reporter-test-token');
  vi.spyOn(authApi, 'me').mockResolvedValue(reporter);
  vi.spyOn(analyticsApi, 'dashboard').mockImplementation(
    async (filters, scope) => analyticsFixture(scope, filters),
  );
  vi.spyOn(requestsApi, 'list').mockImplementation(async (filters) =>
    page(
      filters?.size === 1 ? [] : [request],
      filters?.page ?? 0,
      filters?.size === 1 ? 3 : 24,
      filters?.size ?? 10,
    ),
  );
  vi.spyOn(requestsApi, 'get').mockResolvedValue(request);
  vi.spyOn(requestsApi, 'reporterWork').mockResolvedValue(reporterWork);
  vi.spyOn(requestsApi, 'catalog').mockImplementation(
    async <T extends Reference>(
      resource: 'buildings' | 'rooms' | 'categories',
      current: number,
      buildingId?: number,
    ) =>
      page(
        (resource === 'buildings'
          ? [building, otherBuilding]
          : resource === 'categories'
            ? [category]
            : buildingId === 10
              ? [room]
              : []) as T[],
        current,
      ),
  );
  vi.spyOn(requestsApi, 'history').mockResolvedValue(
    page([
      {
        id: 1,
        previousStatus: null,
        newStatus: 'OPEN',
        changedAt: request.createdAt,
      },
    ]),
  );
  vi.spyOn(requestsApi, 'comments').mockResolvedValue(page([]));
  vi.spyOn(requestsApi, 'attachments').mockResolvedValue(page([]));
  vi.spyOn(notificationsApi, 'count').mockResolvedValue({ unreadCount: 2 });
  vi.spyOn(notificationsApi, 'list').mockResolvedValue(page([notification]));
  vi.spyOn(notificationsApi, 'read').mockResolvedValue(undefined);
  vi.stubGlobal('URL', URL);
  URL.createObjectURL = vi.fn(() => 'blob:test-photo');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cache?.clear();
  session.setToken(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('reporter dashboard and request lists', () => {
  it('uses a scoped analytics snapshot and a bounded recent-request query', async () => {
    renderApp();
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Campus' }),
    ).toBeInTheDocument();
    const counts = screen.getByRole('region', {
      name: 'Maintenance analytics',
    });
    const totalLink = await within(counts).findByRole('link', {
      name: 'Requests submitted',
    });
    expect(
      within(totalLink.parentElement!).getByText('24'),
    ).toBeInTheDocument();
    expect(
      within(counts)
        .getByRole('table', { name: 'Current request statuses, exact counts' })
        .querySelectorAll('tbody tr'),
    ).toHaveLength(10);
    expect(analyticsApi.dashboard).toHaveBeenCalledWith(
      expect.objectContaining({
        from: expect.any(String),
        to: expect.any(String),
      }),
      'REPORTER',
      expect.any(AbortSignal),
    );
    expect(requestsApi.list).toHaveBeenCalledWith(
      { page: 0, size: 5, sort: 'updatedAt,desc' },
      expect.any(AbortSignal),
    );
    expect(
      screen.getByRole('link', { name: /Flickering classroom/ }),
    ).toHaveAttribute('href', '/reporter/requests/42');
  });
  it('shows dashboard loading, empty and retry states without inventing counts', async () => {
    vi.mocked(requestsApi.list).mockRejectedValueOnce(
      new ApiError('Connection unavailable'),
    );
    renderApp();
    expect(
      await screen.findByText('Connection unavailable'),
    ).toBeInTheDocument();
    vi.mocked(requestsApi.list).mockResolvedValue(page([]));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('Your first report starts here'),
    ).toBeInTheDocument();
  });
  it('supports title/description search, official priority, status, sorting and server pagination', async () => {
    renderApp('/reporter/requests');
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText('Search title or description'),
      'lighting',
    );
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.selectOptions(
      screen.getByLabelText('Status', { exact: true }),
      'RESOLVED',
    );
    await user.selectOptions(
      screen.getByLabelText('Official priority'),
      'HIGH',
    );
    await user.selectOptions(screen.getByLabelText('Sort by'), 'createdAt,asc');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(requestsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          size: 10,
          search: 'lighting',
          status: 'RESOLVED',
          priority: 'HIGH',
          sort: 'createdAt,asc',
        }),
        expect.any(AbortSignal),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByLabelText('Search title or description')).toHaveValue(
      '',
    );
    expect(screen.getByLabelText('Status', { exact: true })).toHaveValue('');
    expect(screen.getByLabelText('Official priority')).toHaveValue('');
  });
  it('keeps deep-linked status filters and handles an empty request list', async () => {
    vi.mocked(requestsApi.list).mockResolvedValue(page([]));
    renderApp('/reporter/requests?status=REOPENED');
    expect(await screen.findByText('No matching requests')).toBeInTheDocument();
    expect(screen.getByLabelText('Status', { exact: true })).toHaveValue(
      'REOPENED',
    );
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
  it('preserves analytics date boundaries in server filters and resets pagination on edits', async () => {
    renderApp(
      '/reporter/requests?page=2&status=OPEN&submittedFrom=2026-11-01T00:00:00Z&submittedTo=2026-11-04T00:00:00Z',
    );
    const user = userEvent.setup();
    const from = await screen.findByLabelText('Created from (UTC)');
    expect(requestsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 2,
        status: 'OPEN',
        submittedFrom: '2026-11-01T00:00:00Z',
        submittedTo: '2026-11-04T00:00:00Z',
      }),
      expect.any(AbortSignal),
    );
    await user.clear(from);
    await waitFor(() =>
      expect(requestsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 0,
          submittedFrom: undefined,
          submittedTo: '2026-11-04T00:00:00Z',
        }),
        expect.any(AbortSignal),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(requestsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 0,
          status: undefined,
          submittedFrom: undefined,
          submittedTo: undefined,
        }),
        expect.any(AbortSignal),
      ),
    );
    expect(screen.getByText(/Active filters: None/)).toBeInTheDocument();
  });
  it('does not show fabricated zero counts while dashboard queries are pending', async () => {
    vi.mocked(requestsApi.list).mockImplementation(() => new Promise(() => {}));
    vi.mocked(analyticsApi.dashboard).mockImplementation(
      () => new Promise(() => {}),
    );
    renderApp();
    expect(
      await screen.findByText('Loading recent requests'),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('region', { name: 'Maintenance analytics' }),
      ).queryByText('0'),
    ).not.toBeInTheDocument();
  });
});

async function fillRequest() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Issue title'), 'Broken light');
  await user.type(
    screen.getByLabelText('Detailed description'),
    'The ceiling light no longer turns on.',
  );
  await screen.findByRole('option', { name: 'Science Hall (SCI)' });
  await user.selectOptions(
    screen.getByLabelText('Building', { exact: true }),
    '10',
  );
  await user.selectOptions(screen.getByLabelText('Maintenance category'), '20');
  return user;
}
describe('request creation, validation and uploads', () => {
  it('validates before creating and never accepts workflow or ownership fields', async () => {
    const create = vi.spyOn(requestsApi, 'create');
    renderApp('/reporter/requests/new');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Submit Maintenance Request' }),
    );
    expect(
      await screen.findByText('Enter an issue title.'),
    ).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(
      requestSchema.safeParse({
        title: ' ',
        description: ' ',
        buildingId: 0,
        categoryId: 0,
        roomId: null,
        suggestedPriority: 'CRITICAL',
      }).success,
    ).toBe(false);
  });
  it('resets room when building changes and supports building-wide submission', async () => {
    vi.spyOn(requestsApi, 'create').mockResolvedValue(request);
    renderApp('/reporter/requests/new');
    const user = await fillRequest();
    await screen.findByRole('option', { name: 'Lecture Hall 204 (204)' });
    await user.selectOptions(
      screen.getByLabelText('Room / Area (optional)'),
      '30',
    );
    await user.selectOptions(
      screen.getByLabelText('Building', { exact: true }),
      '11',
    );
    expect(screen.getByLabelText('Room / Area (optional)')).toHaveValue('0');
    await user.click(
      screen.getByRole('button', { name: 'Submit Maintenance Request' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Request submitted' }),
    ).toBeInTheDocument();
    expect(requestsApi.create).toHaveBeenCalledWith({
      title: 'Broken light',
      description: 'The ceiling light no longer turns on.',
      buildingId: 11,
      roomId: null,
      categoryId: 20,
      suggestedPriority: 'MEDIUM',
    });
  });
  it('retains a created request after partial photo failure and retries only the failed upload', async () => {
    const create = vi.spyOn(requestsApi, 'create').mockResolvedValue(request);
    const upload = vi
      .spyOn(requestsApi, 'upload')
      .mockResolvedValueOnce(attachment)
      .mockRejectedValueOnce(new ApiError('Storage unavailable', 503))
      .mockResolvedValueOnce({ ...attachment, id: 91 });
    renderApp('/reporter/requests/new');
    const user = await fillRequest();
    await user.upload(screen.getByLabelText('Choose issue photos'), [
      new File(['png'], 'first.png', { type: 'image/png' }),
      new File(['png'], 'second.png', { type: 'image/png' }),
    ]);
    expect(screen.getAllByText(/Selected — not uploaded/)).toHaveLength(2);
    await user.click(
      screen.getByRole('button', { name: 'Submit Maintenance Request' }),
    );
    const retry = await screen.findByRole('button', {
      name: 'Retry second.png',
    });
    expect(
      screen.getByText(/Your request is saved, but some photos/),
    ).toBeInTheDocument();
    await user.click(retry);
    await waitFor(() =>
      expect(
        screen.getAllByText(/Uploaded — confirmed by server/),
      ).toHaveLength(2),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(3);
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(
      upload.mock.invocationCallOrder[0],
    );
  });
  it('rejects oversized files and excessive photo counts before upload', async () => {
    renderApp('/reporter/requests/new');
    const user = await fillRequest();
    const large = new File([new Uint8Array(5242881)], 'large.png', {
      type: 'image/png',
    });
    await user.upload(screen.getByLabelText('Choose issue photos'), large);
    expect(
      await screen.findByText(/Choose nonempty JPEG or PNG/),
    ).toBeInTheDocument();
    await user.upload(
      screen.getByLabelText('Choose issue photos'),
      Array.from(
        { length: 21 },
        (_, i) => new File(['png'], `${i}.png`, { type: 'image/png' }),
      ),
    );
    expect(
      await screen.findByText('Select at most 20 photos.'),
    ).toBeInTheDocument();
  });
  it('prevents duplicate request submissions while saving', async () => {
    const create = vi
      .spyOn(requestsApi, 'create')
      .mockImplementation(() => new Promise(() => {}));
    renderApp('/reporter/requests/new');
    const user = await fillRequest();
    await user.dblClick(
      screen.getByRole('button', { name: 'Submit Maintenance Request' }),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Saving request…' }),
    ).toBeDisabled();
  });
  it('maps backend field validation without losing typed input', async () => {
    vi.spyOn(requestsApi, 'create').mockRejectedValue(
      new ApiError('Check your request.', 400, { title: 'Title not accepted' }),
    );
    renderApp('/reporter/requests/new');
    const user = await fillRequest();
    await user.click(
      screen.getByRole('button', { name: 'Submit Maintenance Request' }),
    );
    expect(await screen.findByText('Title not accepted')).toBeInTheDocument();
    expect(screen.getByLabelText('Issue title')).toHaveValue('Broken light');
  });
});

describe('details, editing and communication', () => {
  it('shows only the safe current technician identity before resolution', async () => {
    vi.mocked(requestsApi.reporterWork).mockResolvedValue({
      ...reporterWork,
      currentAssignment: {
        assignmentId: 8,
        technician: resolutionEpisode.technician,
        assignedAt: request.createdAt,
      },
    });
    renderApp('/reporter/requests/42');
    expect(await screen.findByText('Alex Technician')).toBeInTheDocument();
    expect(
      screen.getByText('No completed resolution has been recorded.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Current resolution')).not.toBeInTheDocument();
  });
  it('displays the public resolution summary and only server-selected final evidence through protected bytes', async () => {
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      status: 'RESOLVED',
    });
    vi.mocked(requestsApi.reporterWork).mockResolvedValue({
      ...reporterWork,
      currentResolutionAssignmentId: 8,
      resolutions: page([resolutionEpisode]),
    });
    vi.spyOn(requestsApi, 'download').mockResolvedValue(
      new Blob(['png'], { type: 'image/png' }),
    );
    const view = renderApp('/reporter/requests/42');
    expect(
      await screen.findByText(resolutionEpisode.summary!),
    ).toBeInTheDocument();
    expect(screen.getByText('Current resolution')).toBeInTheDocument();
    expect(
      await screen.findByRole('img', { name: attachment.filename }),
    ).toHaveAttribute('src', 'blob:test-photo');
    expect(requestsApi.download).toHaveBeenCalledWith(
      42,
      attachment.id,
      expect.any(AbortSignal),
    );
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
  });
  it('keeps old resolution episodes historical after reopening, with no invented legacy summary', async () => {
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      status: 'REOPENED',
    });
    vi.mocked(requestsApi.reporterWork).mockResolvedValue({
      ...reporterWork,
      resolutions: page([
        { ...resolutionEpisode, summary: null, evidence: [] },
      ]),
    });
    renderApp('/reporter/requests/42');
    expect(
      await screen.findByText('Historical resolution'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Current resolution')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'A reporter-visible summary was not recorded for this resolution.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'No final evidence attachments were selected for this resolution.',
      ),
    ).toBeInTheDocument();
  });
  it('loads separate resolution pages without mixing their selected evidence or technician identity', async () => {
    vi.mocked(requestsApi.reporterWork).mockImplementation(
      async (_id, current) => ({
        ...reporterWork,
        currentResolutionAssignmentId: 9,
        resolutions: page(
          [
            {
              ...resolutionEpisode,
              assignmentId: current === 0 ? 8 : 9,
              technician: {
                id: current + 2,
                fullName:
                  current === 0 ? 'First Technician' : 'Second Technician',
              },
              summary:
                current === 0
                  ? 'First repair summary'
                  : 'Second repair summary',
              evidence: [],
            },
          ],
          current,
          21,
        ),
      }),
    );
    renderApp('/reporter/requests/42');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Load more resolutions' }),
    );
    const second = await screen.findByRole('region', {
      name: 'Resolution episode 9',
    });
    expect(
      within(second).getByText('Second repair summary'),
    ).toBeInTheDocument();
    expect(
      within(second).queryByText('First repair summary'),
    ).not.toBeInTheDocument();
    expect(within(second).getByText('Current resolution')).toBeInTheDocument();
    expect(requestsApi.reporterWork).toHaveBeenCalledWith(
      42,
      1,
      expect.any(AbortSignal),
    );
  });
  it('handles resolution read failures without fabricating details and supports retry', async () => {
    vi.mocked(requestsApi.reporterWork).mockRejectedValueOnce(
      new ApiError('Resolution service unavailable', 503),
    );
    renderApp('/reporter/requests/42');
    expect(
      await screen.findByText('Resolution service unavailable'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Alex Technician')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('No current technician assignment.'),
    ).toBeInTheDocument();
  });
  it('refreshes request details together with history, comments and photo metadata', async () => {
    renderApp('/reporter/requests/42');
    await screen.findByRole('heading', { name: request.title });
    await waitFor(() =>
      expect(requestsApi.attachments).toHaveBeenCalledTimes(1),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Refresh details' }),
    );
    await waitFor(() => expect(requestsApi.get).toHaveBeenCalledTimes(2));
    expect(requestsApi.history).toHaveBeenCalledTimes(2);
    expect(requestsApi.comments).toHaveBeenCalledTimes(2);
    expect(requestsApi.attachments).toHaveBeenCalledTimes(2);
  });
  it('renders chronological history including reopened cycles and supports pagination', async () => {
    vi.mocked(requestsApi.history).mockImplementation(async (_id, current) =>
      current === 0
        ? page(
            [
              {
                id: 1,
                previousStatus: 'IN_PROGRESS',
                newStatus: 'RESOLVED',
                changedAt: request.createdAt,
              },
            ],
            0,
            21,
          )
        : page(
            [
              {
                id: 2,
                previousStatus: 'RESOLVED',
                newStatus: 'REOPENED',
                changedAt: request.updatedAt,
              },
            ],
            1,
            21,
          ),
    );
    renderApp('/reporter/requests/42');
    expect(
      await screen.findByText('In progress → Resolved'),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Load more history' }),
    );
    expect(await screen.findByText('Resolved → Reopened')).toBeInTheDocument();
    expect(requestsApi.history).toHaveBeenCalledWith(
      42,
      1,
      expect.any(AbortSignal),
    );
    expect(
      screen.getByText('No completed resolution has been recorded.'),
    ).toBeInTheDocument();
  });
  it.each([403, 404])(
    'conceals inaccessible and nonexistent resources for HTTP %s',
    async (status) => {
      vi.mocked(requestsApi.get).mockRejectedValue(
        new ApiError('Private owner detail', status),
      );
      renderApp('/reporter/requests/999');
      expect(
        await screen.findByText(
          'This resource is unavailable or you do not have access.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Private owner detail'),
      ).not.toBeInTheDocument();
      expect(requestsApi.history).not.toHaveBeenCalled();
    },
  );
  it('replaces every editable field for OPEN edits and preserves server-controlled fields', async () => {
    vi.spyOn(requestsApi, 'update').mockResolvedValue({
      ...request,
      title: 'Updated issue',
    });
    renderApp('/reporter/requests/42/edit');
    const user = userEvent.setup();
    const title = await screen.findByLabelText('Issue title');
    await user.clear(title);
    await user.type(title, 'Updated issue');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(requestsApi.update).toHaveBeenCalledWith(42, {
        title: 'Updated issue',
        description: request.description,
        buildingId: 10,
        roomId: 30,
        categoryId: 20,
        suggestedPriority: 'HIGH',
      }),
    );
  });
  it.each(['VERIFIED', 'CLOSED', 'REJECTED'] as const)(
    'prevents editing a %s request even on a direct URL',
    async (status) => {
      vi.mocked(requestsApi.get).mockResolvedValue({ ...request, status });
      renderApp('/reporter/requests/42/edit');
      expect(
        await screen.findByRole('heading', {
          name: 'This request can no longer be edited',
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Save changes' }),
      ).not.toBeInTheDocument();
    },
  );
  it('refreshes after a stale OPEN edit returns 409', async () => {
    vi.spyOn(requestsApi, 'update').mockRejectedValue(
      new ApiError('State changed', 409),
    );
    renderApp('/reporter/requests/42/edit');
    await screen.findByLabelText('Issue title');
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      status: 'VERIFIED',
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('This request can no longer be edited'),
    ).toBeInTheDocument();
    expect(requestsApi.get).toHaveBeenCalledTimes(2);
  });
  it('requires active replacements for inactive building and category selections', async () => {
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      building: { ...building, active: false },
      category: { ...category, active: false },
    });
    const update = vi.spyOn(requestsApi, 'update');
    renderApp('/reporter/requests/42/edit');
    await screen.findByLabelText('Issue title');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Select a building.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });
  it('renders comments as plain text and invalidates after posting', async () => {
    vi.mocked(requestsApi.comments).mockResolvedValue(
      page([
        {
          id: 5,
          authorId: 2,
          authorRole: 'TECHNICIAN',
          body: '<img src=x onerror=alert(1)>',
          createdAt: request.createdAt,
        },
      ]),
    );
    const comment = vi.spyOn(requestsApi, 'comment').mockResolvedValue({
      id: 6,
      authorId: 1,
      authorRole: 'REPORTER',
      body: 'Thank you',
      createdAt: request.updatedAt,
    });
    renderApp('/reporter/requests/42');
    expect(
      await screen.findByText('<img src=x onerror=alert(1)>'),
    ).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New shared comment'), 'Thank you');
    await user.click(screen.getByRole('button', { name: 'Post Comment' }));
    await waitFor(() => expect(comment).toHaveBeenCalledWith(42, 'Thank you'));
    await waitFor(() => expect(requestsApi.comments).toHaveBeenCalledTimes(2));
  });
  it.each(['CLOSED', 'REJECTED'] as const)(
    'makes %s conversations read-only and hides resolution actions',
    async (status) => {
      vi.mocked(requestsApi.get).mockResolvedValue({ ...request, status });
      renderApp('/reporter/requests/42');
      expect(
        await screen.findByText(/This conversation is read-only/),
      ).toBeInTheDocument();
      expect(
        screen.queryByLabelText('New shared comment'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Reopen Issue' }),
      ).not.toBeInTheDocument();
    },
  );
  it('retrieves protected bytes, groups work episodes and releases object URLs on unmount', async () => {
    vi.mocked(requestsApi.attachments).mockResolvedValue(
      page([
        attachment,
        { ...attachment, id: 91, purpose: 'REPAIR_EVIDENCE', assignmentId: 8 },
        { ...attachment, id: 92, purpose: 'REPAIR_EVIDENCE', assignmentId: 9 },
      ]),
    );
    vi.spyOn(requestsApi, 'download').mockResolvedValue(
      new Blob(['image'], { type: 'image/png' }),
    );
    const view = renderApp('/reporter/requests/42');
    expect(
      await screen.findAllByRole('img', { name: 'light.png' }),
    ).toHaveLength(3);
    expect(requestsApi.download).toHaveBeenCalledWith(
      42,
      90,
      expect.any(AbortSignal),
    );
    expect(
      screen.getByText('Repair uploads · Work episode #8'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Repair uploads · Work episode #9'),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('img', { name: 'light.png' })[0],
    ).toHaveAttribute('src', 'blob:test-photo');
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(3);
  });
  it('reports protected-image failures and permits an authorized retry', async () => {
    vi.mocked(requestsApi.attachments).mockResolvedValue(page([attachment]));
    vi.spyOn(requestsApi, 'download')
      .mockRejectedValueOnce(new ApiError('Storage unavailable', 503))
      .mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    renderApp('/reporter/requests/42');
    await screen.findByText('Storage unavailable');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('img', { name: 'light.png' }),
    ).toBeInTheDocument();
  });
});

describe('resolution decisions, notifications and security', () => {
  it('reports notification errors and recovers to an honest empty state', async () => {
    vi.mocked(notificationsApi.list).mockRejectedValueOnce(
      new ApiError('Notifications offline'),
    );
    renderApp('/reporter/notifications');
    await screen.findByText('Notifications offline');
    vi.mocked(notificationsApi.list).mockResolvedValue(page([]));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  });
  it('rejects a blank shared comment and refreshes a conversation that became read-only', async () => {
    vi.spyOn(requestsApi, 'comment').mockRejectedValue(
      new ApiError('Terminal request conversations are read-only.', 409),
    );
    renderApp('/reporter/requests/42');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Post Comment' }),
    );
    expect(
      await screen.findByText('Enter a comment of 1 to 5000 characters.'),
    ).toBeInTheDocument();
    expect(requestsApi.comment).not.toHaveBeenCalled();
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      status: 'CLOSED',
    });
    await user.type(
      screen.getByLabelText('New shared comment'),
      'A shared update',
    );
    await user.click(screen.getByRole('button', { name: 'Post Comment' }));
    expect(
      await screen.findByText(/This conversation is read-only/),
    ).toBeInTheDocument();
  });
  it('loads subsequent catalog pages and excludes inactive choices', async () => {
    vi.mocked(requestsApi.catalog).mockImplementation(
      async <T extends Reference>(
        resource: 'buildings' | 'rooms' | 'categories',
        current: number,
      ) =>
        resource === 'buildings'
          ? page(
              (current === 0
                ? [building, { ...otherBuilding, active: false }]
                : [{ ...otherBuilding, id: 12, name: 'Arts Hall' }]) as T[],
              current,
              101,
              100,
            )
          : page([category] as T[]),
    );
    renderApp('/reporter/requests/new');
    await screen.findByRole('option', { name: 'Science Hall (SCI)' });
    expect(
      screen.queryByRole('option', { name: 'North Library (LIB)' }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Load more buildings' }),
    );
    expect(
      await screen.findByRole('option', { name: 'Arts Hall (LIB)' }),
    ).toBeInTheDocument();
  });
  it('stops remaining photo uploads when leaving the saved-request confirmation page', async () => {
    vi.spyOn(requestsApi, 'create').mockResolvedValue(request);
    let complete!: (value: typeof attachment) => void;
    const upload = vi.spyOn(requestsApi, 'upload').mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    renderApp('/reporter/requests/new');
    const user = await fillRequest();
    await user.upload(screen.getByLabelText('Choose issue photos'), [
      new File(['png'], 'one.png', { type: 'image/png' }),
      new File(['png'], 'two.png', { type: 'image/png' }),
    ]);
    await user.click(
      screen.getByRole('button', { name: 'Submit Maintenance Request' }),
    );
    await screen.findByRole('heading', { name: 'Request submitted' });
    await user.click(screen.getByRole('link', { name: 'View request' }));
    await screen.findByRole('heading', { name: request.title });
    await act(async () => complete(attachment));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0][3]?.aborted).toBe(true);
  });
  it.each(['confirmation', 'reopening'] as const)(
    'sends the exact timestamp and validated notes for %s',
    async (action) => {
      vi.mocked(requestsApi.get).mockResolvedValue({
        ...request,
        status: 'RESOLVED',
      });
      vi.spyOn(requestsApi, 'decision').mockImplementation(async () => {
        const saved: MaintenanceRequest = {
          ...request,
          status: action === 'confirmation' ? 'CONFIRMED' : 'REOPENED',
        };
        vi.mocked(requestsApi.get).mockResolvedValue(saved);
        return saved;
      });
      renderApp('/reporter/requests/42');
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole('button', {
          name: action === 'confirmation' ? 'Confirm Repair' : 'Reopen Issue',
        }),
      );
      const dialog = screen.getByRole('dialog');
      if (action === 'reopening') {
        await user.click(
          within(dialog).getByRole('button', { name: 'Reopen request' }),
        );
        expect(
          await screen.findByText(/Reopening needs a meaningful reason/),
        ).toBeInTheDocument();
        await user.type(
          screen.getByLabelText('Reason for reopening'),
          'The light still flickers.',
        );
      }
      await user.click(
        within(dialog).getByRole('button', {
          name: action === 'confirmation' ? 'Confirm repair' : 'Reopen request',
        }),
      );
      await waitFor(() =>
        expect(requestsApi.decision).toHaveBeenCalledWith(
          42,
          action,
          '2026-12-07T09:00:00.123456Z',
          action === 'reopening' ? 'The light still flickers.' : undefined,
        ),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(requestsApi.history).toHaveBeenCalledTimes(2);
    },
  );
  it('refetches stale resolution state after 409 and prevents blind retries', async () => {
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      status: 'RESOLVED',
    });
    vi.spyOn(requestsApi, 'decision').mockRejectedValue(
      new ApiError('Stale timestamp', 409),
    );
    renderApp('/reporter/requests/42');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Confirm Repair' }),
    );
    vi.mocked(requestsApi.get).mockResolvedValue({
      ...request,
      status: 'CONFIRMED',
    });
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Confirm repair',
      }),
    );
    expect(
      await screen.findByText(/Current details have been refreshed/),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Confirm repair',
      }),
    ).toBeDisabled();
    expect(requestsApi.get).toHaveBeenCalledTimes(2);
  });
  it('honors notification access, unread filters, pagination and mark-all', async () => {
    vi.mocked(notificationsApi.list).mockResolvedValue(
      page(
        [
          notification,
          {
            ...notification,
            id: 71,
            requestId: null,
            requestAccessible: false,
            readAt: request.updatedAt,
          },
        ],
        0,
        25,
      ),
    );
    renderApp('/reporter/notifications');
    const user = userEvent.setup();
    expect(
      await screen.findAllByRole('link', { name: 'View request #42' }),
    ).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Mark read' }));
    await waitFor(() => expect(notificationsApi.read).toHaveBeenCalledWith(70));
    await user.click(screen.getByRole('button', { name: 'Unread (2)' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(notificationsApi.list).toHaveBeenLastCalledWith(
        1,
        true,
        expect.any(AbortSignal),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(notificationsApi.read).toHaveBeenCalledWith());
  });
  it.each(['TECHNICIAN', 'ADMIN'] as const)(
    'blocks direct reporter URLs for %s without fetching reporter data',
    async (role) => {
      vi.mocked(authApi.me).mockResolvedValue({ ...reporter, role });
      renderApp('/reporter/requests/42');
      expect(
        await screen.findByRole('heading', {
          name: 'This workspace is restricted',
        }),
      ).toBeInTheDocument();
      expect(requestsApi.get).not.toHaveBeenCalled();
    },
  );
  it('clears reporter data and redirects on session expiry during requests', async () => {
    renderApp('/reporter/requests/42');
    await screen.findByRole('heading', { name: request.title });
    act(() => session.expire());
    expect(
      await screen.findByRole('heading', { name: 'Sign in to FixFlow' }),
    ).toBeInTheDocument();
    expect(cache.getQueryData(['requests', 42])).toBeUndefined();
    expect(screen.queryByText(request.description)).not.toBeInTheDocument();
  });
});
