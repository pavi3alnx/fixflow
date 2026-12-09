import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  assertFits,
  state,
  domain,
  description,
  photo,
  http,
  json,
  otp,
  verify,
  login,
  register,
  operation,
  openRequest,
  record,
  screenshot,
} from './support';
import type { Analytics } from '../src/features/analytics/api/analytics-api';
import type {
  Attachment,
  Page as ApiPage,
} from '../src/features/requests/types';

test.describe.configure({ mode: 'serial' });
const reporterEmail = 'reporter' + domain;
const technicianEmail = 'technician' + domain;
const otherEmail = 'other-reporter' + domain;
const secondTechEmail = 'second-technician' + domain;
const privateNote =
  'Private synthetic diagnostic information, never reporter visible.';
let adminToken = '',
  reporterToken = '',
  techToken = '',
  otherToken = '',
  secondTechToken = '';
let buildingId = 0,
  categoryId = 0,
  technicianId = 0,
  secondTechId = 0,
  requestId = 0;
const title = 'Leaking sink in Science Hall';

async function createRequest(
  page: Page,
  name: string,
  ml = false,
  issuePhoto = false,
) {
  await page.locator('a[href="/reporter/requests/new"]').first().click();
  await page.getByLabel('Issue title').fill(name);
  await page.getByLabel('Detailed description').fill(description);
  await page
    .getByLabel('Building', { exact: true })
    .selectOption(String(buildingId));
  await page.locator('#request-room').selectOption('0');
  await page
    .getByLabel('Maintenance category', { exact: true })
    .selectOption(String(categoryId));
  if (ml) {
    const response = page.waitForResponse((r) =>
      r.url().endsWith('/api/ml/category-suggestion'),
    );
    await page
      .getByRole('button', { name: 'Suggest category', exact: true })
      .click();
    const prediction = (await (await response).json()) as {
      status: string;
      categoryId: number;
      categoryCode: string;
    };
    expect(prediction.status).toBe('AVAILABLE');
    expect(prediction.categoryCode).toBe('PLUMBING'); // Existing trusted fixed FF-13 artifact.
    await expect(
      page.getByLabel('Maintenance category', { exact: true }),
    ).toHaveValue(String(categoryId));
    await page.getByRole('button', { name: 'Apply suggestion' }).click();
    await expect(
      page.getByLabel('Maintenance category', { exact: true }),
    ).toHaveValue(String(prediction.categoryId));
    await page
      .getByLabel('Maintenance category', { exact: true })
      .selectOption(String(categoryId));
    await expect(
      page.getByText(/Suggestion manually overridden/),
    ).toBeVisible();
    await screenshot(page, 'ml-category-suggestion');
  }
  if (issuePhoto)
    await page.getByLabel('Choose issue photos').setInputFiles(photo);
  await screenshot(page, 'report-request');
  const response = page.waitForResponse(
    (r) =>
      r.url() === state.api + '/api/maintenance-requests' &&
      r.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Submit Maintenance Request' })
    .click();
  const result = await response;
  expect(result.status()).toBe(201);
  const created = (await result.json()) as { id: number; status: string };
  expect(created.id).toBeGreaterThan(0);
  expect(created.status).toBe('OPEN');
  if (issuePhoto)
    await expect(page.getByText(/Uploaded.*confirmed by server/)).toBeVisible();
  await page.getByRole('link', { name: 'View request', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  return created.id;
}

async function repair(
  page: Page,
  admin: Page,
  name: string,
  summary: string,
  reopened = false,
) {
  await openRequest(admin, 'admin', name);
  await operation(admin, 'Update Official Priority', {
    'Official priority': 'URGENT',
  });
  await operation(
    admin,
    reopened ? 'Verify Reopened Request' : 'Verify Request',
  );
  await operation(admin, 'Assign Technician', {
    'Eligible technician': String(technicianId),
  });
  await openRequest(page, 'technician', name);
  await operation(page, 'Accept Assignment');
  await operation(page, 'Start Work');
  await operation(page, 'Add Progress Notes', {
    'Reason / work notes': privateNote,
  });
  await operation(page, 'Hold Work', {
    'Reason / work notes': 'Awaiting a replacement washer from stores.',
  });
  await operation(page, 'Resume Work');
  await page.getByLabel('Choose repair evidence').setInputFiles(photo);
  await page
    .getByRole('button', { name: 'Upload repair.png', exact: true })
    .click();
  const evidence = page.getByRole('group', {
    name: /Evidence selected for final resolution/,
  });
  await evidence.getByRole('checkbox').last().check();
  await operation(page, 'Mark as Resolved', {
    'Private repair notes': privateNote,
    'Reporter-visible summary (optional)': summary,
  });
  await expect(page).toHaveURL(/\/technician\/history$/);
}

test('real three-role OTP, repair, reopen, evidence, notifications, ML and analytics workflow', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const adminContext = await browser.newContext();
  const reporterContext = await browser.newContext();
  const techContext = await browser.newContext();
  const admin = await adminContext.newPage(),
    reporter = await reporterContext.newPage(),
    tech = await techContext.newPage();
  await test.step('Administrator completes normal SMTP OTP verification', async () => {
    expect(
      (
        await http('', '/api/auth/login', 'POST', {
          email: state.adminEmail,
          password: state.password,
        })
      ).status,
    ).toBe(401);
    await verify(admin, state.adminEmail);
    adminToken = await login(admin, state.adminEmail, 'admin');
    await screenshot(admin, 'admin-dashboard');
    const building = await json<{ id: number }>(
      adminToken,
      '/api/buildings',
      'POST',
      { code: 'SCI', name: 'Science Hall', active: true },
    );
    buildingId = building.id;
    await json(adminToken, '/api/rooms', 'POST', {
      buildingId,
      code: '204',
      name: 'Lecture Hall 204',
      active: true,
    });
    const categories = await json<ApiPage<{ id: number; code: string }>>(
      adminToken,
      '/api/categories?size=100',
    );
    expect(categories.content).toHaveLength(7);
    categoryId = categories.content.find((c) => c.code === 'CLEANING')!.id;
  });
  await test.step('Administrator provisions technicians; technicians verify received OTPs', async () => {
    await admin.locator('a[href="/admin/technicians"]').first().click();
    await operation(admin, 'Create Technician', {
      'Full name': 'Alex Technician',
      'University email': technicianEmail,
      'Staff ID': 'FF15-TECH',
      Department: 'Campus Facilities',
      'Initial password': state.password,
      'Confirm initial password': state.password,
    });
    await verify(tech, technicianEmail);
    techToken = await login(tech, technicianEmail, 'technician');
    technicianId = (await json<{ id: number }>(techToken, '/api/auth/me')).id;
    await screenshot(tech, 'technician-dashboard');
    await json(adminToken, '/api/admin/technicians', 'POST', {
      fullName: 'Morgan Technician',
      email: secondTechEmail,
      studentStaffId: 'FF15-TECH-2',
      department: 'Campus Facilities',
      password: state.password,
    });
    const spare = await browser.newPage();
    await verify(spare, secondTechEmail);
    secondTechToken = await login(spare, secondTechEmail, 'technician');
    secondTechId = (await json<{ id: number }>(secondTechToken, '/api/auth/me'))
      .id;
    await spare.close();
  });
  await test.step('Reporter registers, receives real mail, rejects incorrect OTP and logs in', async () => {
    await register(reporter, reporterEmail);
    const actual = await otp(reporterEmail);
    await reporter
      .getByLabel('Verification code', { exact: true })
      .fill(actual === '000000' ? '111111' : '000000');
    await reporter.getByRole('button', { name: /Verify email/i }).click();
    await expect(reporter.getByRole('alert')).toBeVisible();
    await reporter
      .getByLabel('Verification code', { exact: true })
      .fill(actual);
    await reporter.getByRole('button', { name: /Verify email/i }).click();
    await expect(reporter).toHaveURL(/\/login$/);
    reporterToken = await login(reporter, reporterEmail, 'reporter');
    await screenshot(reporter, 'reporter-dashboard');
  });
  await test.step('Reporter applies real ML suggestion, overrides it and persists issue photo', async () => {
    requestId = await createRequest(reporter, title, true, true);
    expect((await record(reporterToken, requestId)).title).toBe(title);
    await expect
      .poll(
        async () =>
          (
            await json<ApiPage<Attachment>>(
              reporterToken,
              `/api/maintenance-requests/${requestId}/attachments`,
            )
          ).content.length,
      )
      .toBe(1);
    await screenshot(reporter, 'reporter-tracking');
    await reporter
      .getByLabel('New shared comment')
      .fill('The sink is available for repair after lectures.');
    await reporter.getByRole('button', { name: 'Post Comment' }).click();
    await expect(
      reporter.getByText('The sink is available for repair after lectures.', {
        exact: true,
      }),
    ).toBeVisible();
  });
  await test.step('Actual technician accept/start/progress/hold/resume/evidence/resolve', async () => {
    await repair(
      tech,
      admin,
      title,
      'The worn washer was replaced and the sink is dry.',
    );
    expect((await record(reporterToken, requestId)).status).toBe('RESOLVED');
  });
  await test.step('Reporter sees only public summary and selected evidence; reopens', async () => {
    await openRequest(reporter, 'reporter', title);
    await expect(
      reporter.getByText('The worn washer was replaced and the sink is dry.', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      reporter
        .getByText('Technician: Alex Technician', { exact: true })
        .first(),
    ).toBeVisible();
    await expect(reporter.getByText(privateNote, { exact: false })).toHaveCount(
      0,
    );
    const work = await json<{
      resolutions: ApiPage<{ assignmentId: number; evidence: Attachment[] }>;
    }>(reporterToken, `/api/maintenance-requests/${requestId}/reporter-work`);
    expect(work.resolutions.content).toHaveLength(1);
    expect(work.resolutions.content[0].evidence).toHaveLength(1);
    await expect(reporter.locator('.resolution-episode img')).toHaveCount(1);
    await expect(reporter.locator('.resolution-episode img')).toHaveAttribute(
      'src',
      /^blob:/,
    );
    await reporter
      .getByRole('button', { name: 'Reopen Issue', exact: true })
      .click();
    await reporter
      .getByLabel('Reason for reopening')
      .fill('A small leak returned during the next inspection.');
    await reporter
      .getByRole('dialog')
      .getByRole('button', { name: 'Reopen request', exact: true })
      .click();
    await expect
      .poll(async () => (await record(reporterToken, requestId)).status)
      .toBe('REOPENED');
  });
  await test.step('Second repair stays isolated from historical resolution and is confirmed/closed', async () => {
    await repair(
      tech,
      admin,
      title,
      'The supply connection was resealed and pressure tested.',
      true,
    );
    await openRequest(reporter, 'reporter', title);
    const work = await json<{
      currentResolutionAssignmentId: number;
      resolutions: ApiPage<{ assignmentId: number; evidence: Attachment[] }>;
    }>(reporterToken, `/api/maintenance-requests/${requestId}/reporter-work`);
    expect(work.resolutions.content).toHaveLength(2);
    const selectedIds = work.resolutions.content.flatMap((episode) =>
      episode.evidence.map((file) => file.id),
    );
    expect(selectedIds).toHaveLength(2);
    expect(new Set(selectedIds).size).toBe(2);
    expect(JSON.stringify(work)).not.toContain(privateNote);
    await expect(
      reporter.getByText('Historical resolution', { exact: true }),
    ).toHaveCount(1);
    await expect(
      reporter.getByText('Current resolution', { exact: true }),
    ).toHaveCount(1);
    expect(
      new Set(work.resolutions.content.map((r) => r.assignmentId)).size,
    ).toBe(2);
    await expect(
      reporter.getByText(
        'The supply connection was resealed and pressure tested.',
        { exact: true },
      ),
    ).toBeVisible();
    await reporter
      .getByRole('button', { name: 'Confirm Repair', exact: true })
      .click();
    await reporter
      .getByRole('dialog')
      .getByRole('button', { name: 'Confirm repair', exact: true })
      .click();
    await expect
      .poll(async () => (await record(reporterToken, requestId)).status)
      .toBe('CONFIRMED');
    await openRequest(admin, 'admin', title);
    await operation(admin, 'Close Request');
    expect((await record(reporterToken, requestId)).status).toBe('CLOSED');
  });
  await test.step('Separate request rejection remains terminal and visible to reporter', async () => {
    const rejected = await createRequest(reporter, 'Duplicate sink inspection');
    await openRequest(admin, 'admin', 'Duplicate sink inspection');
    await operation(admin, 'Reject Request', {
      'Administrative reason': 'Duplicate of the completed repair request.',
    });
    expect((await record(reporterToken, rejected)).status).toBe('REJECTED');
    await openRequest(reporter, 'reporter', 'Duplicate sink inspection');
    await expect(
      reporter.getByText('Rejected', { exact: true }).first(),
    ).toBeVisible();
  });
  await test.step('Real persisted notifications and scoped analytics', async () => {
    await reporter.locator('a[href="/reporter/notifications"]').first().click();
    await expect(
      reporter.getByRole('heading', {
        name: 'Notification Center',
        exact: true,
      }),
    ).toBeVisible();
    const notifications = await json<ApiPage<{ id: number; message: string }>>(
      reporterToken,
      '/api/notifications',
    );
    expect(notifications.content.length).toBeGreaterThan(0);
    expect(JSON.stringify(notifications)).not.toContain(privateNote);
    await reporter
      .getByRole('button', { name: 'Mark read', exact: true })
      .first()
      .click();
    await reporter
      .getByRole('button', { name: 'Mark all as read', exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (
            await json<{ unreadCount: number }>(
              reporterToken,
              '/api/notifications/unread-count',
            )
          ).unreadCount,
      )
      .toBe(0);
    const data = await json<Analytics>(
      reporterToken,
      '/api/analytics/dashboard',
    );
    expect(data.summary.totalRequests).toBe(2);
    expect(data.summary.closed).toBe(1);
    expect(data.statuses.find((s) => s.key === 'REJECTED')?.count).toBe(1);
    expect(data.resolutions.completedRepairs).toBe(2);
    expect(data.resolutions.repairSamples).toBe(2);
    expect(data.resolutions.firstResolutionSamples).toBe(1);
    expect(data.summary.outstandingUrgent).toBe(0); // The urgent repair is closed.
    const episodes = await json<
      ApiPage<{ assignment: { startedAt: string; resolvedAt: string } }>
    >(adminToken, `/api/admin/maintenance-requests/${requestId}/assignments`);
    const elapsed = episodes.content.map(
      (e) =>
        (Date.parse(e.assignment.resolvedAt) -
          Date.parse(e.assignment.startedAt)) /
        1000,
    );
    expect(data.resolutions.repairSeconds).toBeCloseTo(
      elapsed.reduce((s, n) => s + n, 0) / elapsed.length,
      2,
    );
    const persisted = await record(reporterToken, requestId);
    expect(persisted.priority).toBe('URGENT');
    const firstResolutionMs = Math.min(
      ...episodes.content.map((e) => Date.parse(e.assignment.resolvedAt)),
    );
    expect(data.resolutions.firstResolutionSeconds).toBeCloseTo(
      (firstResolutionMs - Date.parse(persisted.createdAt)) / 1000,
      2,
    );
    const date = persisted.createdAt.slice(0, 10);
    const day = await json<Analytics>(
      reporterToken,
      `/api/analytics/dashboard?from=${date}&to=${date}`,
    );
    expect(day.trends).toHaveLength(1);
    expect(day.trends[0].date).toBe(date);
    expect(data.categories.reduce((s, r) => s + r.count, 0)).toBe(2);
    expect(data.buildings.reduce((s, r) => s + r.count, 0)).toBe(2);
    const techData = await json<Analytics>(
      techToken,
      '/api/analytics/dashboard',
    );
    expect(techData.summary.totalRequests).toBe(0);
    expect(techData.resolutions.completedRepairs).toBe(2);
    expect(
      (await json<Analytics>(adminToken, '/api/analytics/dashboard')).summary
        .totalRequests,
    ).toBe(2);
  });
  await test.step('Actual ML outage preserves manual request submission', async () => {
    const stopped = await fetch(state.control + '/ml/stop', {
      method: 'POST',
      headers: { 'X-FF15-Control': state.controlToken },
    });
    expect(stopped.status).toBe(204);
    await reporter.locator('a[href="/reporter/requests/new"]').first().click();
    await reporter
      .getByLabel('Issue title')
      .fill('Manual report while inference is offline');
    await reporter.getByLabel('Detailed description').fill(description);
    await reporter
      .getByRole('button', { name: 'Suggest category', exact: true })
      .click();
    await expect(
      reporter.getByText(/Suggestions are currently unavailable/),
    ).toBeVisible();
    await reporter
      .getByLabel('Building', { exact: true })
      .selectOption(String(buildingId));
    await reporter
      .getByLabel('Maintenance category', { exact: true })
      .selectOption(String(categoryId));
    const response = reporter.waitForResponse(
      (r) =>
        r.url() === state.api + '/api/maintenance-requests' &&
        r.request().method() === 'POST',
    );
    await reporter
      .getByRole('button', { name: 'Submit Maintenance Request' })
      .click();
    expect((await response).status()).toBe(201);
  });
  await adminContext.close();
  await reporterContext.close();
  await techContext.close();
});

test('real HTTP ownership, roles, stale tokens, reassignment and attachment negatives', async ({
  browser,
}) => {
  const other = await browser.newPage();
  await register(other, otherEmail, 'Other Demo Reporter');
  await verify(other, otherEmail);
  otherToken = await login(other, otherEmail, 'reporter');
  expect(
    (await http('', `/api/maintenance-requests/${requestId}`)).status,
  ).toBe(401);
  expect((await http('invalid.jwt.token', '/api/auth/me')).status).toBe(401);
  expect(
    (await http(otherToken, `/api/maintenance-requests/${requestId}`)).status,
  ).toBe(404);
  expect((await http(reporterToken, '/api/admin/technicians')).status).toBe(
    403,
  );
  expect(
    (await http(reporterToken, '/api/admin/bootstrap', 'POST', {})).status,
  ).toBe(403);
  expect(
    (await http(techToken, `/api/maintenance-requests/${requestId}`)).status,
  ).toBe(404);
  const photos = await json<ApiPage<Attachment>>(
    reporterToken,
    `/api/maintenance-requests/${requestId}/attachments`,
  );
  for (const file of photos.content) {
    expect(
      (
        await http(
          otherToken,
          `/api/maintenance-requests/${requestId}/attachments/${file.id}/download`,
        )
      ).status,
    ).toBe(404);
    const download = await http(
      reporterToken,
      `/api/maintenance-requests/${requestId}/attachments/${file.id}/download`,
    );
    expect(download.status).toBe(200);
    expect(download.headers.get('content-type')).toContain('image/png');
  }
  const otherRequest = await json<{ id: number; updatedAt: string }>(
    otherToken,
    '/api/maintenance-requests',
    'POST',
    {
      title: 'Reassignment access boundary',
      description,
      buildingId,
      categoryId,
      suggestedPriority: 'MEDIUM',
    },
  );
  const id = otherRequest.id,
    root = `/api/admin/maintenance-requests/${id}`;
  const wrongPurpose = new FormData();
  wrongPurpose.set(
    'file',
    new Blob([new Uint8Array(readFileSync(photo))], { type: 'image/png' }),
    'repair.png',
  );
  wrongPurpose.set('purpose', 'UNKNOWN');
  expect(
    (
      await fetch(state.api + `/api/maintenance-requests/${id}/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${otherToken}` },
        body: wrongPurpose,
      })
    ).status,
  ).toBe(400);
  const oversized = new FormData();
  oversized.set(
    'file',
    new Blob([new Uint8Array(6 * 1024 * 1024)], { type: 'image/png' }),
    'oversized.png',
  );
  oversized.set('purpose', 'ISSUE_PHOTO');
  expect(
    (
      await fetch(state.api + `/api/maintenance-requests/${id}/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${otherToken}` },
        body: oversized,
      })
    ).status,
  ).toBe(413);
  const invalid = new FormData();
  invalid.set(
    'file',
    new Blob(['not an image'], { type: 'image/png' }),
    'invalid.png',
  );
  invalid.set('purpose', 'ISSUE_PHOTO');
  expect(
    (
      await fetch(state.api + `/api/maintenance-requests/${id}/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${otherToken}` },
        body: invalid,
      })
    ).status,
  ).toBe(415);
  expect(
    (
      await http(adminToken, root + '/status', 'PATCH', {
        status: 'CLOSED',
        expectedUpdatedAt: otherRequest.updatedAt,
      })
    ).status,
  ).toBe(409);
  await json(adminToken, root + '/verification', 'PATCH', {
    status: 'VERIFIED',
    expectedUpdatedAt: otherRequest.updatedAt,
  });
  expect(
    (
      await http(adminToken, root + '/priority', 'PATCH', {
        priority: 'URGENT',
        expectedUpdatedAt: otherRequest.updatedAt,
      })
    ).status,
  ).toBe(409);
  await json(adminToken, root + '/assignments', 'POST', {
    technicianId,
    expectedUpdatedAt: (await record(adminToken, id)).updatedAt,
  });
  expect(
    (
      await http(
        secondTechToken,
        `/api/technician/maintenance-requests/${id}/accept`,
        'PATCH',
        { expectedUpdatedAt: (await record(adminToken, id)).updatedAt },
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await http(adminToken, root + '/assignments', 'POST', {
        technicianId,
        expectedUpdatedAt: (await record(adminToken, id)).updatedAt,
      })
    ).status,
  ).toBe(409);
  const beforeReassignment = await json<
    ApiPage<{ id: number; requestId: number | null }>
  >(techToken, '/api/notifications?size=100');
  const assignmentNotice = beforeReassignment.content.find(
    (n) => n.requestId === id,
  );
  expect(assignmentNotice).toBeDefined();
  await json(adminToken, root + '/assignment', 'PATCH', {
    technicianId: secondTechId,
    reason: 'Balancing the isolated demo workload.',
    expectedUpdatedAt: (await record(adminToken, id)).updatedAt,
  });
  expect(
    (await http(techToken, `/api/maintenance-requests/${id}`)).status,
  ).toBe(404);
  for (const action of ['accept', 'start'])
    await json(
      secondTechToken,
      `/api/technician/maintenance-requests/${id}/${action}`,
      'PATCH',
      { expectedUpdatedAt: (await record(adminToken, id)).updatedAt },
    );
  const foreignEvidence = photos.content.find(
    (p) => p.purpose === 'REPAIR_EVIDENCE',
  )!;
  expect(
    (
      await http(
        secondTechToken,
        `/api/technician/maintenance-requests/${id}/resolve`,
        'PATCH',
        {
          expectedUpdatedAt: (await record(adminToken, id)).updatedAt,
          repairNotes: privateNote,
          reporterSummary: 'Safe summary',
          evidenceAttachmentIds: [foreignEvidence.id],
        },
      )
    ).status,
  ).toBe(400);
  const notes = await json<
    ApiPage<{
      id: number;
      requestId: number | null;
      requestAccessible: boolean;
    }>
  >(techToken, '/api/notifications');
  expect(
    notes.content.some(
      (n) =>
        n.id === assignmentNotice!.id &&
        n.requestId === null &&
        !n.requestAccessible,
    ),
  ).toBe(true);
  expect(
    (
      await http(otherToken, '/api/maintenance-requests', 'POST', {
        title: 'Invalid catalog request',
        description,
        buildingId: 922337,
        categoryId,
        suggestedPriority: 'MEDIUM',
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await http('', '/api/auth/register', 'POST', {
        fullName: 'Duplicate Reporter',
        email: otherEmail,
        studentStaffId: 'duplicate-id',
        department: 'Test',
        password: state.password,
      })
    ).status,
  ).toBe(202);
  const otherIdentity = await json<{ id: number }>(otherToken, '/api/auth/me');
  const profile = await json<{ updatedAt: string }>(
    adminToken,
    `/api/admin/users/${otherIdentity.id}`,
  );
  await json(adminToken, `/api/admin/users/${otherIdentity.id}`, 'PUT', {
    fullName: 'Other Demo Reporter',
    department: 'Campus Facilities',
    enabled: false,
    administrativelyDisabled: true,
    expectedUpdatedAt: profile.updatedAt,
  });
  expect((await http(otherToken, '/api/auth/me')).status).toBe(401);
  await other.locator('a[href="/reporter/notifications"]').first().click();
  await expect(other).toHaveURL(/\/login/);
  expect(
    (
      await http('', '/api/auth/login', 'POST', {
        email: otherEmail,
        password: state.password,
      })
    ).status,
  ).toBe(401);
  await other.close();
});

test('real dashboards, responsive layouts, keyboard dialogs and accessible chart alternatives', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const adminContext = await browser.newContext();
  const reporterContext = await browser.newContext();
  const techContext = await browser.newContext();
  const admin = await adminContext.newPage(),
    reporter = await reporterContext.newPage(),
    tech = await techContext.newPage();
  await login(admin, state.adminEmail, 'admin');
  await login(reporter, reporterEmail, 'reporter');
  await login(tech, secondTechEmail, 'technician');
  for (const page of [admin, reporter, tech]) {
    for (const width of [1440, 1280, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(
        page.getByRole('heading', {
          name: 'Maintenance analytics',
          exact: true,
        }),
      ).toBeVisible();
      await assertFits(page);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page
      .getByRole('button', { name: 'Last 7 days', exact: true })
      .click();
    await expect(page).toHaveURL(/a_from=/);
    await page.getByText(/View daily data table/).click();
    await expect(
      page.getByRole('table', { name: 'Daily events, UTC' }),
    ).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      accessibility.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  }
  await reporter.locator('a[href="/reporter/requests/new"]').first().click();
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await reporter.setViewportSize({ width, height: 1000 });
    await expect(reporter.getByLabel('Issue title')).toBeVisible();
    await assertFits(reporter);
  }
  await reporter.setViewportSize({ width: 1440, height: 1000 });
  await screenshot(admin, 'analytics');
  await admin.keyboard.press('Control+Home');
  await screenshot(admin, 'admin-dashboard');
  await reporter.locator('a[href="/reporter"]').first().click();
  await expect(
    reporter.getByRole('heading', { name: 'Welcome, Demo', exact: true }),
  ).toBeVisible();
  await screenshot(reporter, 'reporter-dashboard');
  await tech.keyboard.press('Control+Home');
  await screenshot(tech, 'technician-dashboard');
  await admin.locator('a[href="/admin/requests"]').first().click();
  await expect(admin).toHaveURL(/\/admin\/requests$/);
  await expect(
    admin.getByRole('heading', { name: 'Maintenance Requests', exact: true }),
  ).toBeVisible();
  await screenshot(admin, 'admin-request-management');
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await admin.setViewportSize({ width, height: 1000 });
    await assertFits(admin);
  }

  await openRequest(
    tech,
    'technician',
    'Reassignment access boundary',
    'active',
  );
  await screenshot(tech, 'technician-work-details');
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await tech.setViewportSize({ width, height: 1000 });
    await assertFits(tech);
  }
  await tech.setViewportSize({ width: 1440, height: 1000 });

  const trigger = tech.getByRole('button', {
    name: 'Hold Work',
    exact: true,
  });
  await trigger.focus();
  await tech.keyboard.press('Enter');
  await expect(tech.getByRole('dialog')).toBeVisible();
  await tech.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await tech.setViewportSize({ width: 320, height: 900 });
  await tech.getByRole('button', { name: 'Open navigation' }).click();
  await expect(tech.getByRole('dialog')).toBeVisible();
  await tech.keyboard.press('Escape');
  await reporter.setViewportSize({ width: 1440, height: 1000 });
  await reporter
    .getByRole('button', { name: 'Sign out', exact: true })
    .first()
    .click();
  await expect(reporter).toHaveURL(/\/login$/);
  await screenshot(reporter, 'login');
  await reporter.goto(state.web + '/admin');
  await expect(reporter).toHaveURL(/\/login/);
  await adminContext.close();
  await reporterContext.close();
  await techContext.close();
});

test('received OTP expires and a fresh SMTP OTP is required', async ({
  page,
}) => {
  const email = 'expiry-reporter' + domain;
  await register(page, email, 'Expiry Demo Reporter');
  const old = await otp(email);
  await new Promise((resolve) => setTimeout(resolve, 46_000));
  await page.getByLabel('Verification code', { exact: true }).fill(old);
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Resend code', exact: true }).click();
  await expect.poll(async () => (await otp(email)) !== old).toBe(true);
  await page
    .getByLabel('Verification code', { exact: true })
    .fill(await otp(email));
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});
