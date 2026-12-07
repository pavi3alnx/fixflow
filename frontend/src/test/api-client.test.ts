import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import { api, publicApi, session, toApiError } from '../services/api-client';

function problem(status: number, data: unknown, headers = {}) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    config,
    undefined,
    { data, status, statusText: 'Error', headers, config },
  );
}
afterEach(() => session.setToken(null));
describe('central API error handling', () => {
  it('maps ProblemDetail field validation', () => {
    const error = toApiError(
      problem(400, {
        detail: 'Request validation failed.',
        errors: [{ field: 'email', message: 'Invalid email' }],
      }),
    );
    expect(error.status).toBe(400);
    expect(error.fields.email).toBe('Invalid email');
  });
  it.each([401, 403, 409, 429])(
    'provides a safe fallback for HTTP %s',
    (status) => {
      const error = toApiError(problem(status, '<html>proxy error</html>'));
      expect(error.message).not.toContain('<html>');
      expect(error.status).toBe(status);
    },
  );
  it('handles network errors and hides unexpected server internals', () => {
    expect(toApiError(new AxiosError('network')).message).toContain(
      'Unable to reach',
    );
    expect(
      toApiError(problem(500, { detail: 'private database stack trace' }))
        .message,
    ).not.toContain('private');
    expect(
      toApiError(problem(429, {}, { 'retry-after': '120' })).retryAfter,
    ).toBe(120);
    expect(toApiError(problem(429, {})).retryAfter).toBe(60);
  });
  it('attaches bearer tokens only to authorized API requests', async () => {
    session.setToken('in-memory-token');
    for (const client of [api, publicApi])
      await client.get('/example', {
        adapter: async (request) => {
          expect(request.headers.Authorization).toBe(
            client === api ? 'Bearer in-memory-token' : undefined,
          );
          return {
            config: request,
            headers: {},
            status: 200,
            statusText: 'OK',
            data: {},
          };
        },
      });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
  it('does not let a late 401 from an old session invalidate a newer token', async () => {
    session.setToken('old-token');
    let rejectOld!: (error: unknown) => void;
    let requestConfig: import('axios').InternalAxiosRequestConfig | undefined;
    const pending = api
      .get('/example', {
        adapter: (request) => {
          requestConfig = request;
          return new Promise((_resolve, reject) => {
            rejectOld = reject;
          });
        },
      })
      .catch(() => undefined);
    // Axios request interceptors run asynchronously.
    await new Promise((resolve) => setTimeout(resolve, 0));
    session.setToken('new-token');
    const request = requestConfig!;
    rejectOld(
      new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', request, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config: request,
        data: {},
      }),
    );
    await pending;
    expect(session.token()).toBe('new-token');
  });
});
