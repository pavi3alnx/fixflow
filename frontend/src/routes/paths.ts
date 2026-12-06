import type { Role } from '../features/auth/types';
export const roleNames: Record<Role, string> = {
  REPORTER: 'Reporter',
  TECHNICIAN: 'Technician',
  ADMIN: 'Administrator',
};
export const roleHomes: Record<Role, string> = {
  REPORTER: '/reporter',
  TECHNICIAN: '/technician',
  ADMIN: '/admin',
};
// Only known in-app destinations for the authenticated role can be restored.
export function safeDestination(value: unknown, role: Role): string {
  return typeof value === 'string' &&
    [roleHomes[role], '/profile'].includes(value)
    ? value
    : roleHomes[role];
}
