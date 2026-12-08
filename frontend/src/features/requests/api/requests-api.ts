import { api } from '../../../services/api-client';
import type {
  Attachment,
  Comment,
  HistoryEntry,
  MaintenanceRequest,
  Page,
  Reference,
  RequestFilters,
  RequestInput,
  Room,
  ReporterWork,
} from '../types';
const root = '/api/maintenance-requests';
export const requestsApi = {
  list: async (params: RequestFilters = {}, signal?: AbortSignal) =>
    (await api.get<Page<MaintenanceRequest>>(root, { params, signal })).data,
  get: async (id: number, signal?: AbortSignal) =>
    (await api.get<MaintenanceRequest>(`${root}/${id}`, { signal })).data,
  reporterWork: async (id: number, page: number, signal?: AbortSignal) =>
    (
      await api.get<ReporterWork>(`${root}/${id}/reporter-work`, {
        params: { page, size: 20 },
        signal,
      })
    ).data,
  create: async (body: RequestInput) =>
    (await api.post<MaintenanceRequest>(root, body)).data,
  update: async (id: number, body: RequestInput) =>
    (await api.put<MaintenanceRequest>(`${root}/${id}`, body)).data,
  history: async (id: number, page: number, signal?: AbortSignal) =>
    (
      await api.get<Page<HistoryEntry>>(`${root}/${id}/history`, {
        params: { page, size: 20 },
        signal,
      })
    ).data,
  comments: async (id: number, page: number, signal?: AbortSignal) =>
    (
      await api.get<Page<Comment>>(`${root}/${id}/comments`, {
        params: { page, size: 20 },
        signal,
      })
    ).data,
  comment: async (id: number, body: string) =>
    (await api.post<Comment>(`${root}/${id}/comments`, { body })).data,
  attachments: async (id: number, page: number, signal?: AbortSignal) =>
    (
      await api.get<Page<Attachment>>(`${root}/${id}/attachments`, {
        params: { page, size: 20 },
        signal,
      })
    ).data,
  download: async (id: number, attachmentId: number, signal?: AbortSignal) =>
    (
      await api.get<Blob>(
        `${root}/${id}/attachments/${attachmentId}/download`,
        { responseType: 'blob', signal },
      )
    ).data,
  upload: async (
    id: number,
    file: File,
    progress: (percent: number) => void,
    signal?: AbortSignal,
    purpose: 'ISSUE_PHOTO' | 'REPAIR_EVIDENCE' = 'ISSUE_PHOTO',
  ) => {
    const body = new FormData();
    body.append('file', file);
    body.append('purpose', purpose);
    return (
      await api.post<Attachment>(`${root}/${id}/attachments`, body, {
        headers: { 'Content-Type': undefined },
        signal,
        onUploadProgress: (event) => {
          if (event.total)
            progress(Math.round((event.loaded / event.total) * 100));
        },
      })
    ).data;
  },
  decision: async (
    id: number,
    action: 'confirmation' | 'reopening',
    expectedUpdatedAt: string,
    notes?: string,
  ) =>
    (
      await api.patch<MaintenanceRequest>(`${root}/${id}/${action}`, {
        expectedUpdatedAt,
        ...(notes ? { notes } : {}),
      })
    ).data,
  catalog: async <T extends Reference = Reference>(
    resource: 'buildings' | 'rooms' | 'categories',
    page: number,
    buildingId?: number,
    signal?: AbortSignal,
  ) =>
    (
      await api.get<Page<T>>(`/api/${resource}`, {
        params: {
          page,
          size: 100,
          active: true,
          ...(buildingId ? { buildingId } : {}),
        },
        signal,
      })
    ).data,
};
export type { Room };
