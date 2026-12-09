import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth/components/auth-provider';
import { authApi } from '../features/auth/api/auth-api';
import { session, ApiError } from '../services/api-client';
import { OperationsDetails } from '../features/requests/components/operations-details';
import { TaskActions } from '../features/technician/components/task-actions';
import { technicianApi } from '../features/technician/api/technician-api';
import { adminApi } from '../features/admin/api/admin-api';
import { AdminRequestActions } from '../features/admin/components/admin-request-actions';
import { CatalogPage } from '../features/admin/pages/catalog-page';
import { AccountDetailsPage } from '../features/admin/pages/accounts-page';
import { WorkHistoryPage } from '../features/technician/pages/work-history-page';
import { requestsApi } from '../features/requests/api/requests-api';
import { request, reporter, attachment, page } from './reporter-fixtures';
import type {
  Assignment,
  Account,
} from '../features/requests/types/operations';
const technician = { ...reporter, id: 2, role: 'TECHNICIAN' as const };
const assignment: Assignment = {
  id: 8,
  requestId: 42,
  technicianId: 2,
  assignedAt: request.createdAt,
  acceptedAt: request.createdAt,
  startedAt: request.createdAt,
  resolvedAt: null,
  endedAt: null,
  endReason: null,
  repairNotes: 'Confidential diagnostic log',
  evidenceAttachmentIds: [],
};
const profile: Account = {
  ...reporter,
  studentStaffId: 'ST100',
  enabled: true,
  emailVerified: true,
  administrativelyDisabled: false,
  updatedAt: '2026-12-07T09:00:00.123456',
  role: 'REPORTER',
};
function view(element: React.ReactNode, path = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <Routes>
            <Route path="*" element={element} />
            <Route path="/admin/users/:id" element={element} />
            <Route path="/admin/requests/:id" element={element} />
          </Routes>
        </AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  session.setToken('test-token');
  vi.spyOn(authApi, 'me').mockResolvedValue(technician);
  vi.spyOn(requestsApi, 'attachments').mockResolvedValue(page([]));
  vi.spyOn(adminApi, 'accounts').mockResolvedValue(page([]));
  vi.spyOn(technicianApi, 'action').mockResolvedValue(request);
  vi.spyOn(adminApi, 'workflow').mockResolvedValue({});
});
afterEach(() => {
  session.setToken(null);
  vi.restoreAllMocks();
});
it('accepts without manufacturing a status or altering the exact concurrency token', async () => {
  const user = view(
    <TaskActions
      request={{ ...request, status: 'ASSIGNED' }}
      assignment={{ ...assignment, acceptedAt: null, startedAt: null }}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Accept Assignment' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Accept Assignment',
    }),
  );
  await waitFor(() =>
    expect(technicianApi.action).toHaveBeenCalledWith(42, 'accept', {
      expectedUpdatedAt: request.updatedAt,
    }),
  );
  expect(
    screen.queryByRole('button', { name: 'Start Work' }),
  ).not.toBeInTheDocument();
});
it('keeps private resolution notes separate and sends only explicitly selected current evidence', async () => {
  vi.mocked(requestsApi.attachments).mockResolvedValue(
    page([
      {
        ...attachment,
        id: 91,
        purpose: 'REPAIR_EVIDENCE',
        assignmentId: 8,
        uploadedBy: 2,
      },
      {
        ...attachment,
        id: 92,
        purpose: 'REPAIR_EVIDENCE',
        assignmentId: 7,
        uploadedBy: 2,
      },
      {
        ...attachment,
        id: 93,
        purpose: 'REPAIR_EVIDENCE',
        assignmentId: 8,
        uploadedBy: 3,
      },
    ]),
  );
  const user = view(
    <TaskActions
      request={{ ...request, status: 'IN_PROGRESS' }}
      assignment={assignment}
    />,
  );
  await user.click(await screen.findByRole('checkbox'));
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: 'Mark as Resolved' }));
  await user.type(
    screen.getByLabelText('Private repair notes'),
    'Confidential internal diagnosis',
  );
  await user.type(
    screen.getByLabelText('Reporter-visible summary (optional)'),
    'The light is repaired.',
  );
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Mark as Resolved',
    }),
  );
  await waitFor(() =>
    expect(technicianApi.action).toHaveBeenCalledWith(42, 'resolve', {
      expectedUpdatedAt: request.updatedAt,
      repairNotes: 'Confidential internal diagnosis',
      reporterSummary: 'The light is repaired.',
      evidenceAttachmentIds: [91],
    }),
  );
});
it('does not copy private notes into an omitted public summary', async () => {
  const user = view(
    <TaskActions
      request={{ ...request, status: 'IN_PROGRESS' }}
      assignment={assignment}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Mark as Resolved' }));
  await user.type(
    screen.getByLabelText('Private repair notes'),
    'Internal diagnostic details',
  );
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Mark as Resolved',
    }),
  );
  await waitFor(() =>
    expect(technicianApi.action).toHaveBeenCalledWith(42, 'resolve', {
      expectedUpdatedAt: request.updatedAt,
      repairNotes: 'Internal diagnostic details',
      evidenceAttachmentIds: [],
    }),
  );
});
it.each([403, 404, 409])(
  'blocks automatic retries on %s and asks for a fresh review',
  async (status) => {
    vi.mocked(technicianApi.action).mockRejectedValue(
      new ApiError('Record changed', status),
    );
    const user = view(
      <TaskActions
        request={{ ...request, status: 'ASSIGNED' }}
        assignment={{ ...assignment, acceptedAt: null }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Accept Assignment' }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Accept Assignment' }),
    );
    expect(
      await screen.findByText(/No action was retried/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Accept Assignment' }),
    ).toBeDisabled();
    expect(technicianApi.action).toHaveBeenCalledTimes(1);
  },
);
it('requires a rejection reason and uses the verification endpoint', async () => {
  const user = view(<AdminRequestActions request={request} />);
  await user.click(screen.getByRole('button', { name: 'Reject Request' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Reject Request',
    }),
  );
  expect(adminApi.workflow).not.toHaveBeenCalled();
  await user.type(
    screen.getByLabelText('Administrative reason'),
    'Duplicate report verified',
  );
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Reject Request',
    }),
  );
  await waitFor(() =>
    expect(adminApi.workflow).toHaveBeenCalledWith(42, 'verification', {
      status: 'REJECTED',
      reason: 'Duplicate report verified',
      expectedUpdatedAt: request.updatedAt,
    }),
  );
});
it.each([
  ['RESOLVED', 'Reopen Request', 'REOPENED'],
  ['REOPENED', 'Verify Reopened Request', 'VERIFIED'],
  ['CONFIRMED', 'Close Request', 'CLOSED'],
] as const)(
  'uses the dedicated admin transition for %s',
  async (status, label, target) => {
    const user = view(<AdminRequestActions request={{ ...request, status }} />);
    await user.click(screen.getByRole('button', { name: label }));
    if (status === 'RESOLVED')
      await user.type(
        screen.getByLabelText('Administrative reason'),
        'Further work is needed',
      );
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: label }),
    );
    await waitFor(() =>
      expect(adminApi.workflow).toHaveBeenCalledWith(
        42,
        'status',
        expect.objectContaining({
          status: target,
          expectedUpdatedAt: request.updatedAt,
        }),
      ),
    );
  },
);
it('filters ineligible technicians and submits a real eligible ID for assignment', async () => {
  vi.mocked(adminApi.accounts).mockResolvedValue(
    page([
      { ...profile, id: 2, fullName: 'Eligible technician' },
      {
        ...profile,
        id: 3,
        fullName: 'Unverified technician',
        emailVerified: false,
      },
    ]),
  );
  vi.spyOn(adminApi, 'workload').mockResolvedValue({
    totalActive: 3,
    pendingAcceptance: 1,
    breakdown: [],
  });
  const user = view(
    <AdminRequestActions request={{ ...request, status: 'VERIFIED' }} />,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Assign Technician' }),
  );
  await user.selectOptions(screen.getByLabelText('Eligible technician'), '2');
  expect(
    screen.queryByRole('option', { name: 'Unverified technician' }),
  ).not.toBeInTheDocument();
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Assign Technician',
    }),
  );
  await waitFor(() =>
    expect(adminApi.workflow).toHaveBeenCalledWith(42, 'assignments', {
      technicianId: 2,
      expectedUpdatedAt: request.updatedAt,
    }),
  );
});
it('deactivates catalog records by complete PUT without deleting them', async () => {
  vi.spyOn(adminApi, 'catalog').mockResolvedValue(
    page([
      {
        id: 10,
        code: 'SCI',
        name: 'Science Hall',
        description: 'Existing description',
        active: true,
      },
    ]),
  );
  const save = vi.spyOn(adminApi, 'saveCatalog').mockResolvedValue({
    id: 10,
    code: 'SCI',
    name: 'Science Hall',
    description: 'Existing description',
    active: false,
  });
  const user = view(<CatalogPage />);
  await user.click(
    await screen.findByRole('button', { name: 'Edit Building SCI' }),
  );
  await user.selectOptions(screen.getByLabelText('Active'), 'false');
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Edit Building SCI',
    }),
  );
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('buildings', 10, {
      code: 'SCI',
      name: 'Science Hall',
      description: 'Existing description',
      active: false,
    }),
  );
});
it('updates reporter profiles with an unchanged LocalDateTime token and boolean flags', async () => {
  vi.spyOn(adminApi, 'account').mockResolvedValue(profile);
  const update = vi.spyOn(adminApi, 'updateAccount').mockResolvedValue(profile);
  const user = view(<AccountDetailsPage kind="users" />, '/admin/users/1');
  await user.click(
    await screen.findByRole('button', { name: 'Update Account' }),
  );
  await user.selectOptions(screen.getByLabelText('Enable account'), 'false');
  await user.selectOptions(
    screen.getByLabelText('Administratively suspend account'),
    'true',
  );
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Update Account',
    }),
  );
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith('users', 1, {
      fullName: profile.fullName,
      department: profile.department,
      enabled: false,
      administrativelyDisabled: true,
      expectedUpdatedAt: profile.updatedAt,
    }),
  );
});
it('keeps former assignment history read-only when current request access is absent', async () => {
  vi.spyOn(technicianApi, 'history').mockResolvedValue(
    page([
      {
        assignmentId: 8,
        requestId: 42,
        title: request.title,
        assignedAt: request.createdAt,
        endedAt: request.updatedAt,
        resolvedAt: null,
        endReason: 'REASSIGNED',
        repairNotes: 'Own historical work',
        reporterSummary: null,
        evidenceAttachmentIds: [],
        requestAccessible: false,
      },
    ]),
  );
  view(<WorkHistoryPage />);
  expect(await screen.findByText('Own historical work')).toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: 'Open current task' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Mark as Resolved' }),
  ).not.toBeInTheDocument();
});

it.each([
  ['ASSIGNED', 'Start Work', 'start'],
  ['IN_PROGRESS', 'Hold Work', 'hold'],
  ['ON_HOLD', 'Resume Work', 'resume'],
  ['IN_PROGRESS', 'Add Progress Notes', 'progress'],
] as const)(
  'sends private work notes through the dedicated %s action',
  async (status, label, action) => {
    const user = view(
      <TaskActions
        request={{ ...request, status }}
        assignment={{
          ...assignment,
          startedAt: status === 'ASSIGNED' ? null : assignment.startedAt,
        }}
      />,
    );
    await user.click(screen.getByRole('button', { name: label }));
    await user.type(screen.getByRole('textbox'), 'Diagnostic work update');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: label }),
    );
    await waitFor(() =>
      expect(technicianApi.action).toHaveBeenCalledWith(42, action, {
        notes: 'Diagnostic work update',
        expectedUpdatedAt: request.updatedAt,
      }),
    );
  },
);

it('clears a cached current assignment after 404 so a reverified request can be assigned again', async () => {
  vi.mocked(authApi.me).mockResolvedValue({ ...reporter, role: 'ADMIN' });
  vi.spyOn(requestsApi, 'get').mockResolvedValue({
    ...request,
    status: 'ASSIGNED',
  });
  vi.spyOn(technicianApi, 'assignment').mockResolvedValue(assignment);
  vi.spyOn(requestsApi, 'history').mockResolvedValue(page([]));
  vi.spyOn(requestsApi, 'comments').mockResolvedValue(page([]));
  vi.spyOn(adminApi, 'audit').mockResolvedValue(page([]));
  vi.spyOn(adminApi, 'assignments').mockResolvedValue(page([]));
  vi.mocked(adminApi.accounts).mockResolvedValue(
    page([{ ...profile, id: 2, role: 'TECHNICIAN' }]),
  );
  const user = view(<OperationsDetails role="admin" />, '/admin/requests/42');
  await screen.findByText(/Episode #8/);
  vi.mocked(requestsApi.get).mockResolvedValue({
    ...request,
    status: 'VERIFIED',
  });
  vi.mocked(technicianApi.assignment).mockRejectedValue(
    new ApiError('No current assignment', 404),
  );
  await user.click(screen.getByRole('button', { name: 'Refresh details' }));
  expect(await screen.findByText('No current assignment.')).toBeInTheDocument();
  expect(screen.queryByText(/Episode #8/)).not.toBeInTheDocument();
  expect(
    await screen.findByRole('button', { name: 'Assign Technician' }),
  ).toBeEnabled();
});
