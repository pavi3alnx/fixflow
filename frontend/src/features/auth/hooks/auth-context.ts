import { createContext, useContext } from 'react';
import type { AuthUser, LoginInput } from '../types';
export interface AuthContextValue {
  user: AuthUser | null;
  status: 'initializing' | 'anonymous' | 'authenticated' | 'error';
  expired: boolean;
  login(input: LoginInput): Promise<AuthUser>;
  logout(): void;
  retry(): void;
}
export const AuthContext = createContext<AuthContextValue | null>(null);
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required');
  return context;
}
