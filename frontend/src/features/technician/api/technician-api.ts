import { api } from '../../../services/api-client';
import type {
  Assignment,
  Page,
  WorkEpisode,
  Workload,
} from '../../requests/types/operations';
import type { MaintenanceRequest } from '../../requests/types';
export type WorkAction =
  'accept' | 'start' | 'hold' | 'resume' | 'progress' | 'resolve';
export const technicianApi = {
  assignment: async (id: number, signal?: AbortSignal) =>
    (
      await api.get<Assignment>(`/api/maintenance-requests/${id}/assignment`, {
        signal,
      })
    ).data,
  workload: async (signal?: AbortSignal) =>
    (await api.get<Workload>('/api/technician/workload', { signal })).data,
  history: async (page: number, signal?: AbortSignal) =>
    (
      await api.get<Page<WorkEpisode>>('/api/technician/work-history', {
        params: { page, size: 10 },
        signal,
      })
    ).data,
  action: async (
    id: number,
    action: WorkAction,
    body: Record<string, unknown>,
  ) =>
    (
      await api.patch<MaintenanceRequest>(
        `/api/technician/maintenance-requests/${id}/${action}`,
        body,
      )
    ).data,
};
