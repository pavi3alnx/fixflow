import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext, type AuthContextValue } from '../hooks/auth-context';
import { authApi } from '../api/auth-api';
import { session } from '../../../services/api-client';
import type { AuthUser, LoginInput } from '../types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] =
    useState<AuthContextValue['status']>('initializing');
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearSession = useCallback(
    (wasExpired = false) => {
      generation.current++;
      clearTimeout(timer.current);
      session.setToken(null);
      void cache.cancelQueries();
      cache.clear();
      setUser(null);
      setStatus('anonymous');
      setExpired(wasExpired);
    },
    [cache],
  );
  useEffect(() => session.onExpired(() => clearSession(true)), [clearSession]);
  useEffect(() => {
    const controller = new AbortController();
    const current = ++generation.current;
    if (!session.token()) {
      setStatus('anonymous');
      return;
    }
    setStatus('initializing');
    authApi
      .me(controller.signal)
      .then((value) => {
        if (current === generation.current) {
          setUser(value);
          setStatus('authenticated');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && current === generation.current)
          setStatus('error');
      });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function login(input: LoginInput) {
    clearSession();
    const current = generation.current;
    const token = await authApi.login(input);
    if (current !== generation.current)
      throw new Error('Session changed. Please sign in again.');
    session.setToken(token.accessToken);
    const expiresAt = Date.now() + token.expiresIn * 1000;
    timer.current = setTimeout(
      () => clearSession(true),
      token.expiresIn * 1000,
    );
    try {
      const account = await authApi.me();
      if (
        current !== generation.current ||
        Date.now() >= expiresAt ||
        !session.token()
      )
        throw new Error('Session expired. Please sign in again.');
      setUser(account);
      setStatus('authenticated');
      setExpired(false);
      return account;
    } catch (error) {
      if (current === generation.current) clearSession();
      throw error;
    }
  }
  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        expired,
        login,
        logout: () => clearSession(),
        retry: () => setAttempt((value) => value + 1),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
