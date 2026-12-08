import { api } from '../../../services/api-client';
import type {
  Account,
  AdminAssignment,
  AuditEntry,
  CatalogRecord,
  Page,
  Workload,
} from '../../requests/types/operations';
export const adminApi = {
  workflow: async (
    id: number,
    action:
      'verification' | 'priority' | 'status' | 'assignment' | 'assignments',
    body: Record<string, unknown>,
  ) =>
    action === 'assignments'
      ? (
          await api.post(
            `/api/admin/maintenance-requests/${id}/assignments`,
            body,
          )
        ).data
      : (
          await api.patch(
            `/api/admin/maintenance-requests/${id}/${action}`,
            body,
          )
        ).data,
  audit: async (id: number, page: number, signal?: AbortSignal) =>
    (
      await api.get<Page<AuditEntry>>(
        `/api/admin/maintenance-requests/${id}/history`,
        { params: { page, size: 20 }, signal },
      )
    ).data,
  assignments: async (id: number, page: number, signal?: AbortSignal) =>
    (
      await api.get<Page<AdminAssignment>>(
        `/api/admin/maintenance-requests/${id}/assignments`,
        { params: { page, size: 20 }, signal },
      )
    ).data,
  accounts: async (
    kind: 'technicians' | 'users',
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ) =>
    (await api.get<Page<Account>>(`/api/admin/${kind}`, { params, signal }))
      .data,
  account: async (
    kind: 'technicians' | 'users',
    id: number,
    signal?: AbortSignal,
  ) => (await api.get<Account>(`/api/admin/${kind}/${id}`, { signal })).data,
  createTechnician: async (body: Record<string, unknown>) =>
    (await api.post<Account>('/api/admin/technicians', body)).data,
  updateAccount: async (
    kind: 'technicians' | 'users',
    id: number,
    body: Record<string, unknown>,
  ) => (await api.put<Account>(`/api/admin/${kind}/${id}`, body)).data,
  workload: async (id: number, signal?: AbortSignal) =>
    (
      await api.get<Workload>(`/api/admin/technicians/${id}/workload`, {
        signal,
      })
    ).data,
  catalog: async (
    resource: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ) =>
    (await api.get<Page<CatalogRecord>>(`/api/${resource}`, { params, signal }))
      .data,
  saveCatalog: async (
    resource: string,
    id: number | undefined,
    body: Record<string, unknown>,
  ) =>
    id
      ? (await api.put<CatalogRecord>(`/api/${resource}/${id}`, body)).data
      : (await api.post<CatalogRecord>(`/api/${resource}`, body)).data,
};
