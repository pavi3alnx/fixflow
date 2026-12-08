import { AxiosError, type AxiosAdapter } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, session } from '../services/api-client';
import { requestsApi } from '../features/requests/api/requests-api';
import { notificationsApi } from '../features/notifications/api/notifications-api';
import { requestSchema } from '../features/requests/schemas/request-schema';
import { request } from './reporter-fixtures';
const originalAdapter = api.defaults.adapter;
afterEach(() => {
  api.defaults.adapter = originalAdapter;
  session.setToken(null);
  vi.restoreAllMocks();
});
function intercept(
  check: (config: Parameters<AxiosAdapter>[0]) => void,
  data: unknown = {},
) {
  api.defaults.adapter = async (config) => {
    check(config);
    return { data, config, status: 200, statusText: 'OK', headers: {} };
  };
}
describe('reporter API contracts', () => {
  it('uses the reporter work contract with pagination, cancellation and bearer authorization', async () => {
    session.setToken('only-in-memory');
    const signal = new AbortController().signal;
    intercept((config) => {
      expect(config.url).toBe('/api/maintenance-requests/42/reporter-work');
      expect(config.params).toEqual({ page: 1, size: 20 });
      expect(config.signal).toBe(signal);
      expect(config.headers.Authorization).toBe('Bearer only-in-memory');
    });
    await requestsApi.reporterWork(42, 1, signal);
  });
  it('uses bearer authorization and Blob response type for protected downloads', async () => {
    session.setToken('only-in-memory');
    const signal = new AbortController().signal;
    const blob = new Blob(['png'], { type: 'image/png' });
    intercept((config) => {
      expect(config.url).toBe(
        '/api/maintenance-requests/42/attachments/90/download',
      );
      expect(config.headers.Authorization).toBe('Bearer only-in-memory');
      expect(config.responseType).toBe('blob');
      expect(config.signal).toBe(signal);
    }, blob);
    expect(await requestsApi.download(42, 90, signal)).toBe(blob);
  });
  it('uploads FormData with the exact file and ISSUE_PHOTO fields without JSON serialization', async () => {
    const file = new File(['png'], 'photo.png', { type: 'image/png' });
    session.setToken('only-in-memory');
    intercept((config) => {
      expect(config.url).toBe('/api/maintenance-requests/42/attachments');
      expect(config.headers.Authorization).toBe('Bearer only-in-memory');
      expect(config.data).toBeInstanceOf(FormData);
      expect(config.data.get('file')).toBe(file);
      expect(config.data.get('purpose')).toBe('ISSUE_PHOTO');
      expect(config.headers.getContentType()).not.toBe('application/json');
    });
    await requestsApi.upload(42, file, vi.fn());
  });
  it.each(['confirmation', 'reopening'] as const)(
    'sends %s to the dedicated PATCH route with unmodified timestamp precision',
    async (action) => {
      intercept((config) => {
        expect(config.method).toBe('patch');
        expect(config.url).toBe(`/api/maintenance-requests/42/${action}`);
        expect(JSON.parse(config.data)).toEqual({
          expectedUpdatedAt: request.updatedAt,
          notes: 'Issue persists',
        });
      });
      await requestsApi.decision(
        42,
        action,
        request.updatedAt,
        'Issue persists',
      );
    },
  );
  it('forwards only supported filters without a reporter ID', async () => {
    const filters = {
      page: 1,
      size: 10,
      status: 'OPEN',
      priority: 'HIGH',
      sort: 'updatedAt,desc',
      buildingId: 10,
      categoryId: 20,
      search: 'light',
    };
    intercept((config) => {
      expect(config.url).toBe('/api/maintenance-requests');
      expect(config.params).toEqual(filters);
      expect(config.params).not.toHaveProperty('reporterId');
    });
    await requestsApi.list(filters);
  });
  it('uses recipient-only notification endpoints and bodyless read actions', async () => {
    const calls: string[] = [];
    intercept((config) => {
      calls.push(`${config.method} ${config.url}`);
      if (config.method === 'patch') expect(config.data).toBeUndefined();
    });
    await notificationsApi.count();
    await notificationsApi.list(2, true);
    await notificationsApi.read(70);
    await notificationsApi.read();
    expect(calls).toEqual([
      'get /api/notifications/unread-count',
      'get /api/notifications',
      'patch /api/notifications/70/read',
      'patch /api/notifications/read-all',
    ]);
  });
  it('expires the active session on a protected request 401', async () => {
    session.setToken('expired-token');
    const expired = vi.fn();
    const unsubscribe = session.onExpired(expired);
    api.defaults.adapter = async (config) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          data: {},
          config,
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
        },
      );
    };
    await expect(requestsApi.get(42)).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledOnce();
    expect(session.token()).toBeNull();
    unsubscribe();
  });
  it('trims editable text, enforces backend lengths and strips unsupported fields', () => {
    const input = {
      title: '  Light issue  ',
      description: '  It flickers.  ',
      buildingId: 10,
      roomId: null,
      categoryId: 20,
      suggestedPriority: 'LOW',
      reporterId: 999,
      priority: 'URGENT',
      status: 'CLOSED',
    };
    const parsed = requestSchema.parse(input);
    expect(parsed.title).toBe('Light issue');
    expect(parsed.description).toBe('It flickers.');
    expect(parsed).not.toHaveProperty('reporterId');
    expect(parsed).not.toHaveProperty('priority');
    expect(parsed).not.toHaveProperty('status');
    expect(
      requestSchema.safeParse({ ...input, title: 'x'.repeat(201) }).success,
    ).toBe(false);
    expect(
      requestSchema.safeParse({ ...input, description: 'x'.repeat(10001) })
        .success,
    ).toBe(false);
    expect(
      requestSchema.safeParse({ ...input, suggestedPriority: 'CRITICAL' })
        .success,
    ).toBe(false);
  });
});
