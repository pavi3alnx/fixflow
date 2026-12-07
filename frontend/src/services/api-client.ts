import axios from 'axios';
import { config } from '../lib/config';

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public fields: Record<string, string> = {},
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!axios.isAxiosError(error))
    return new ApiError('Something went wrong. Please try again.');
  if (!error.response)
    return new ApiError(
      'Unable to reach FixFlow. Check your connection and try again.',
    );
  const { status, data, headers } = error.response;
  const problem =
    data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  if (Array.isArray(problem.errors))
    for (const item of problem.errors) {
      if (
        item &&
        typeof item.field === 'string' &&
        typeof item.message === 'string'
      )
        fields[item.field] = item.message;
    }
  const defaults: Record<number, string> = {
    400: 'Please check your details and try again.',
    401: 'Invalid credentials or account unavailable.',
    403: 'You do not have permission to perform this action.',
    409: 'These details conflict with an existing record.',
    429: 'Too many requests. Please wait before trying again.',
  };
  const detail =
    status < 500 && typeof problem.detail === 'string'
      ? problem.detail
      : undefined;
  const retry = Number(headers['retry-after']);
  return new ApiError(
    detail ||
      defaults[status] ||
      'The service is temporarily unavailable. Please try again.',
    status,
    fields,
    status === 429
      ? Number.isFinite(retry) && retry > 0
        ? retry
        : 60
      : undefined,
  );
}

// Token never leaves memory. Only authenticated requests receive Authorization.
let accessToken: string | null = null;
let sessionRevision = 0;
const listeners = new Set<() => void>();
export const session = {
  token: () => accessToken,
  setToken(token: string | null) {
    accessToken = token;
    sessionRevision++;
  },
  onExpired(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  expire() {
    accessToken = null;
    sessionRevision++;
    listeners.forEach((listener) => listener());
  },
};
const options = {
  baseURL: config.apiBaseUrl,
  timeout: 15000,
  withCredentials: false,
  headers: { 'Content-Type': 'application/json' },
};
export const publicApi = axios.create(options);
export const api = axios.create(options);
// Remember the session for each request, so a late 401 cannot log out a newer login.
const requestRevisions = new WeakMap<object, number>();
api.interceptors.request.use((request) => {
  requestRevisions.set(request, sessionRevision);
  if (accessToken) request.headers.Authorization = `Bearer ${accessToken}`;
  return request;
});
api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      error.config &&
      accessToken &&
      requestRevisions.get(error.config) === sessionRevision
    )
      session.expire();
    return Promise.reject(toApiError(error));
  },
);
publicApi.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(toApiError(error)),
);
