import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsApi } from '../features/analytics/api/analytics-api';
import { analyticsFixture } from './analytics-fixtures';
import { App } from '../app/app';
import { AuthProvider } from '../features/auth/components/auth-provider';
import { authApi } from '../features/auth/api/auth-api';
import { api, ApiError, session } from '../services/api-client';
import type { AuthUser, Role } from '../features/auth/types';
import { safeDestination } from '../routes/paths';
import { registrationSchema } from '../features/auth/schemas/auth-schemas';
import { config } from '../lib/config';
import { AxiosError } from 'axios';
import { requestsApi } from '../features/requests/api/requests-api';
import { technicianApi } from '../features/technician/api/technician-api';
import { adminApi } from '../features/admin/api/admin-api';
import { notificationsApi } from '../features/notifications/api/notifications-api';

const account: AuthUser = {
  id: 1,
  fullName: 'Campus Reporter',
  email: 'reporter@university.example',
  department: 'Engineering',
  role: 'REPORTER',
};
const token = {
  accessToken: 'test-token',
  tokenType: 'Bearer' as const,
  expiresIn: 900,
  user: account,
};
function renderApp(path = '/login', state?: object) {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <QueryClientProvider client={cache}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return cache;
}
async function fillLogin() {
  const user = userEvent.setup();
  await user.type(
    await screen.findByLabelText('University or account email'),
    account.email,
  );
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'test-password-123',
  );
  await user.click(screen.getByRole('button', { name: 'Sign In' }));
  return user;
}
beforeEach(() => {
  session.setToken(null);
  vi.spyOn(authApi, 'me').mockResolvedValue(account);
  // Auth tests isolate the API boundary of the now-functional reporter home.
  const empty = {
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
  };
  vi.spyOn(requestsApi, 'list').mockResolvedValue(empty);
  vi.spyOn(requestsApi, 'catalog').mockResolvedValue(empty);
  vi.spyOn(analyticsApi, 'dashboard').mockImplementation(
    async (filters, scope) => analyticsFixture(scope, filters),
  );
  vi.spyOn(technicianApi, 'workload').mockResolvedValue({
    totalActive: 0,
    pendingAcceptance: 0,
    breakdown: [],
  });
  vi.spyOn(adminApi, 'accounts').mockResolvedValue(empty);
  vi.spyOn(notificationsApi, 'list').mockResolvedValue(empty);
  vi.spyOn(notificationsApi, 'count').mockResolvedValue({ unreadCount: 0 });
});
afterEach(() => {
  session.setToken(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('login and navigation', () => {
  it('validates before calling the API and supports password visibility', async () => {
    const login = vi.spyOn(authApi, 'login');
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sign In' }));
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password', { exact: true })).toHaveAttribute(
      'type',
      'text',
    );
  });
  it.each(['REPORTER', 'TECHNICIAN', 'ADMIN'] as Role[])(
    'loads /me and routes a %s account',
    async (role) => {
      vi.spyOn(authApi, 'login').mockResolvedValue(token);
      vi.mocked(authApi.me).mockResolvedValue({ ...account, role });
      renderApp();
      await fillLogin();
      expect(
        await screen.findByRole('heading', { name: 'Welcome, Campus' }),
      ).toBeInTheDocument();
      expect(authApi.me).toHaveBeenCalled();
      expect(session.token()).toBe('test-token');
      expect(screen.getByRole('navigation')).toHaveAccessibleName(
        new RegExp(
          role === 'ADMIN'
            ? 'Administrator'
            : role === 'TECHNICIAN'
              ? 'Technician'
              : 'Reporter',
        ),
      );
    },
  );
  it('shows generic invalid/unverified error without authenticating', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue(
      new ApiError('Invalid credentials or account unavailable.', 401),
    );
    renderApp();
    await fillLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid credentials or account unavailable.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'If you have not verified your email, use the verification link below.',
    );
    expect(session.token()).toBeNull();
    expect(authApi.me).not.toHaveBeenCalled();
  });
  it.each(['ERR_NETWORK', 'ECONNREFUSED', 'ECONNABORTED'])(
    'shows only connection guidance for %s',
    async (code) => {
      vi.spyOn(authApi, 'login').mockRejectedValue(
        new AxiosError('Connection failed', code),
      );
      renderApp();
      await fillLogin();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /^Unable to reach FixFlow\. Check your connection and try again\.$/,
      );
      expect(screen.getByRole('alert')).not.toHaveTextContent(
        'verified your email',
      );
      expect(session.token()).toBeNull();
      expect(authApi.me).not.toHaveBeenCalled();
    },
  );
  it.each([400, 403, 429, 500])(
    'does not suggest verification for HTTP %s',
    async (status) => {
      vi.spyOn(authApi, 'login').mockRejectedValue(
        new ApiError('Request failed.', status),
      );
      renderApp();
      await fillLogin();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /^Request failed\.$/,
      );
    },
  );
  it('removes previous authentication guidance when a retry fails to connect', async () => {
    vi.spyOn(authApi, 'login')
      .mockRejectedValueOnce(
        new ApiError('Invalid credentials or account unavailable.', 401),
      )
      .mockRejectedValueOnce(
        new AxiosError('Connection failed', 'ERR_NETWORK'),
      );
    renderApp();
    const user = await fillLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'verified your email',
    );
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        /^Unable to reach FixFlow\. Check your connection and try again\.$/,
      ),
    );
  });
  it('clears the token if /me fails after login', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(token);
    vi.mocked(authApi.me).mockRejectedValue(
      new ApiError('Access is denied.', 403),
    );
    renderApp();
    await fillLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Access is denied.',
    );
    expect(session.token()).toBeNull();
  });
  it('blocks protected pages when anonymous', async () => {
    renderApp('/admin');
    expect(
      await screen.findByRole('heading', { name: 'Sign in to FixFlow' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Operations overview')).not.toBeInTheDocument();
  });
  it('does not flash protected content during initialization and restricts other roles', async () => {
    session.setToken('existing-memory-token');
    let resolve!: (value: AuthUser) => void;
    vi.mocked(authApi.me).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    renderApp('/admin');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your session',
    );
    expect(screen.queryByText('Operations overview')).not.toBeInTheDocument();
    await act(async () => resolve(account));
    expect(
      await screen.findByRole('heading', {
        name: 'This workspace is restricted',
      }),
    ).toBeInTheDocument();
  });
  it('cleans sensitive cached data on logout', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(token);
    const cache = renderApp();
    const user = await fillLogin();
    await screen.findByRole('heading', { name: 'Welcome, Campus' });
    cache.setQueryData(['private-requests'], [{ secret: 'private' }]);
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(
      await screen.findByRole('heading', { name: 'Sign in to FixFlow' }),
    ).toBeInTheDocument();
    expect(cache.getQueryData(['private-requests'])).toBeUndefined();
    expect(session.token()).toBeNull();
  });
  it('clears protected content and cache when a session is revoked', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(token);
    const cache = renderApp();
    await fillLogin();
    await screen.findByRole('heading', { name: 'Welcome, Campus' });
    cache.setQueryData(['private'], account);
    act(() => session.expire());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'session expired',
    );
    expect(cache.getQueryData(['private'])).toBeUndefined();
  });
  it('expires the short-lived session without a refresh endpoint', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({ ...token, expiresIn: 1 });
    renderApp();
    await fillLogin();
    await screen.findByRole('heading', { name: 'Welcome, Campus' });
    // A genuine API 401 is also tested below; this exercises the provider expiry timer.
    expect(
      await screen.findByText(/Your session expired/, {}, { timeout: 2500 }),
    ).toBeInTheDocument();
    expect(session.token()).toBeNull();
  });
  it('handles unavailable initialization with retry', async () => {
    session.setToken('memory');
    vi.mocked(authApi.me)
      .mockRejectedValueOnce(new ApiError('Offline'))
      .mockResolvedValueOnce(account);
    renderApp('/reporter');
    expect(
      await screen.findByRole('heading', {
        name: 'Unable to load your session',
      }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Campus' }),
    ).toBeInTheDocument();
  });
  it('rejects external, protocol-relative, and cross-role post-login destinations', () => {
    for (const value of [
      'https://evil.example',
      '//evil.example',
      '/admin',
      '/reporter/../admin',
    ])
      expect(safeDestination(value, 'REPORTER')).toBe('/reporter');
    expect(safeDestination('/profile', 'TECHNICIAN')).toBe('/profile');
  });
});

describe('reporter registration', () => {
  it('checks configured university domains exactly without guessing subdomains', () => {
    const previous = config.universityDomains;
    config.universityDomains = ['university.example'];
    const input = {
      fullName: 'Campus Reporter',
      email: account.email,
      studentStaffId: 'ST-1',
      department: 'Engineering',
      password: 'test-password-123',
      confirmPassword: 'test-password-123',
    };
    try {
      expect(registrationSchema.safeParse(input).success).toBe(true);
      expect(
        registrationSchema.safeParse({
          ...input,
          email: 'student@sub.university.example',
        }).success,
      ).toBe(false);
      expect(
        registrationSchema.safeParse({
          ...input,
          email: 'student@university.example.attacker.example',
        }).success,
      ).toBe(false);
    } finally {
      config.universityDomains = previous;
    }
  });
  it('enforces backend lengths, exact email domains, matching passwords and UTF-8 byte limits', () => {
    const input = {
      fullName: 'Student',
      email: account.email,
      studentStaffId: 'S1',
      department: 'Science',
      password: 'long-password',
      confirmPassword: 'long-password',
    };
    expect(registrationSchema.safeParse(input).success).toBe(true);
    expect(
      registrationSchema.safeParse({ ...input, password: 'short' }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({
        ...input,
        password: 'é'.repeat(40),
        confirmPassword: 'é'.repeat(40),
      }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...input, department: '' }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({
        ...input,
        confirmPassword: 'different-password',
      }).success,
    ).toBe(false);
  });
  it('submits only reporter DTO fields then preserves the generic duplicate-safe result', async () => {
    const register = vi.spyOn(authApi, 'register').mockResolvedValue({
      message: 'If the account is eligible, a verification email will be sent.',
    });
    renderApp('/register');
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText('Full name'),
      'Campus Reporter',
    );
    await user.type(
      screen.getByLabelText('University email address'),
      account.email,
    );
    await user.type(screen.getByLabelText('Student / staff ID'), 'ST-123');
    await user.type(screen.getByLabelText('Department'), 'Engineering');
    await user.type(
      screen.getByLabelText('Password', { exact: true }),
      'test-password-123',
    );
    await user.type(
      screen.getByLabelText('Confirm password'),
      'test-password-123',
    );
    await user.click(
      screen.getByRole('button', { name: 'Create Reporter Account' }),
    );
    expect(
      await screen.findByRole('heading', {
        name: 'Verify your university email',
      }),
    ).toBeInTheDocument();
    expect(register).toHaveBeenCalledWith({
      fullName: 'Campus Reporter',
      email: account.email,
      studentStaffId: 'ST-123',
      department: 'Engineering',
      password: 'test-password-123',
    });
    expect(
      screen.getByText(
        'If the account is eligible, a verification email will be sent.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Resend code in/ }),
    ).toBeDisabled();
  });
});

describe('email verification', () => {
  it('validates a six-digit code, supports paste, and returns to login without a token', async () => {
    const verify = vi
      .spyOn(authApi, 'verify')
      .mockResolvedValue({ message: 'Email verified. You may now log in.' });
    renderApp('/verify-email', { email: account.email });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Verify email' }),
    );
    expect(
      await screen.findByText('Enter the six-digit verification code.'),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText('Verification code'));
    await user.paste('012345');
    await user.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(
      await screen.findByText('Email verified. You may now sign in.'),
    ).toBeInTheDocument();
    expect(verify).toHaveBeenCalledWith({
      email: account.email,
      otp: '012345',
    });
    expect(session.token()).toBeNull();
  });
  it('handles invalid/expired codes and resend cooldown without claiming delivery', async () => {
    vi.spyOn(authApi, 'verify').mockRejectedValue(
      new ApiError('Verification code is invalid or unavailable.', 400),
    );
    const resend = vi.spyOn(authApi, 'resend').mockResolvedValue({
      message: 'If the account is eligible, a verification email will be sent.',
    });
    renderApp('/verify-email', { email: account.email });
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText('Verification code'),
      '123456',
    );
    await user.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'invalid or unavailable',
    );
    await user.click(screen.getByRole('button', { name: 'Resend code' }));
    expect(resend).toHaveBeenCalledWith(account.email);
    expect(
      await screen.findByRole('button', { name: /Resend code in/ }),
    ).toBeDisabled();
  });
  it('enforces throttling for verify and resend', async () => {
    vi.spyOn(authApi, 'resend').mockRejectedValue(
      new ApiError('Too many requests. Please retry later.', 429, {}, 60),
    );
    renderApp('/verify-email', { email: account.email });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Resend code' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests',
    );
    expect(screen.getByRole('button', { name: 'Verify email' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Resend code in/ }),
    ).toBeDisabled();
  });
});

it('an authenticated 401 clears the current session through the real interceptor', async () => {
  session.setToken('revoked');
  renderApp('/reporter');
  await screen.findByRole('heading', { name: 'Welcome, Campus' });
  await act(async () => {
    await api
      .get('/api/test', {
        adapter: async (request) => {
          const { AxiosError } = await import('axios');
          throw new AxiosError(
            'Unauthorized',
            'ERR_BAD_REQUEST',
            request,
            undefined,
            {
              status: 401,
              statusText: 'Unauthorized',
              headers: {},
              config: request,
              data: {},
            },
          );
        },
      })
      .catch(() => undefined);
  });
  await waitFor(() =>
    expect(
      screen.getByRole('heading', { name: 'Sign in to FixFlow' }),
    ).toBeInTheDocument(),
  );
  expect(session.token()).toBeNull();
});
