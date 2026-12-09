import { z } from 'zod';
import { api, ApiError } from '../../../services/api-client';
import { statuses } from '../../requests/types';

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const seconds = z.number().nonnegative().finite().nullable();
const group = z.object({
  id: z.number().int().positive().nullable(),
  code: z.string(),
  name: z.string(),
  count,
});
const schema = z.object({
  scope: z.enum(['REPORTER', 'TECHNICIAN', 'ADMIN']),
  generatedAt: z.iso.datetime(),
  from: z.iso.date(),
  to: z.iso.date(),
  timezone: z.literal('UTC'),
  buildingId: z.number().int().positive().nullable(),
  categoryId: z.number().int().positive().nullable(),
  summary: z.object({
    totalRequests: count,
    outstanding: count,
    outstandingUrgent: count,
    pendingAcceptance: count,
    awaitingVerification: count,
    awaitingAssignment: count,
    activeWork: count,
    resolved: count,
    confirmed: count,
    closed: count,
  }),
  resolutions: z.object({
    completedRepairs: count,
    repairSeconds: seconds,
    repairSamples: count,
    firstResolutionSeconds: seconds,
    firstResolutionSamples: count,
  }),
  statuses: z.array(z.object({ key: z.enum(statuses), count })).length(10),
  categories: z.array(group).max(21),
  buildings: z.array(group).max(21),
  trends: z
    .array(z.object({ date: z.iso.date(), created: count, completed: count }))
    .min(1)
    .max(90),
  workload: z
    .array(
      z.object({
        technicianId: z.number().int().positive(),
        name: z.string(),
        assigned: count,
        inProgress: count,
        onHold: count,
        pendingAcceptance: count,
        total: count,
        totalTechnicians: count,
      }),
    )
    .max(20),
});
export type Analytics = z.infer<typeof schema>;
export interface AnalyticsFilters {
  from: string;
  to: string;
  buildingId?: number;
  categoryId?: number;
}
export const analyticsApi = {
  dashboard: async (
    filters: AnalyticsFilters,
    scope: Analytics['scope'],
    signal?: AbortSignal,
  ) => {
    const response = await api.get<unknown>('/api/analytics/dashboard', {
      params: filters,
      signal,
    });
    const parsed = schema.safeParse(response.data);
    if (!parsed.success || parsed.data.scope !== scope)
      throw new ApiError(
        'The analytics response is incomplete or invalid. Please try again.',
      );
    const data = parsed.data;
    const firstDay = Date.parse(data.from + 'T00:00:00Z');
    const dayCount =
      (Date.parse(data.to + 'T00:00:00Z') - firstDay) / 86400000 + 1;
    const sum = (rows: { count: number }[]) =>
      rows.reduce((total, row) => total + row.count, 0);
    if (
      data.from !== filters.from ||
      data.to !== filters.to ||
      data.buildingId !== (filters.buildingId ?? null) ||
      data.categoryId !== (filters.categoryId ?? null) ||
      new Set(data.statuses.map((s) => s.key)).size !== 10 ||
      sum(data.statuses) !== data.summary.totalRequests ||
      sum(data.categories) !== data.summary.totalRequests ||
      sum(data.buildings) !== data.summary.totalRequests ||
      data.trends.length !== dayCount ||
      data.trends.some(
        (row, index) =>
          row.date !==
          new Date(firstDay + index * 86400000).toISOString().slice(0, 10),
      ) ||
      data.trends.reduce((total, row) => total + row.completed, 0) !==
        data.resolutions.completedRepairs ||
      (data.resolutions.repairSamples === 0) !==
        (data.resolutions.repairSeconds === null) ||
      (data.resolutions.firstResolutionSamples === 0) !==
        (data.resolutions.firstResolutionSeconds === null)
    )
      throw new ApiError(
        'The analytics response is inconsistent. Please try again.',
      );
    return data;
  },
};
