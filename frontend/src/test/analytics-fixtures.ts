import type {
  Analytics,
  AnalyticsFilters,
} from '../features/analytics/api/analytics-api';
import { period } from '../features/analytics/components/analytics-filters';
import { statuses } from '../features/requests/types';
export function analyticsFixture(
  scope: Analytics['scope'] = 'REPORTER',
  filters: AnalyticsFilters = period(),
): Analytics {
  const first = Date.parse(filters.from + 'T00:00:00Z');
  const length = (Date.parse(filters.to + 'T00:00:00Z') - first) / 86400000 + 1;
  const trends = Array.from({ length }, (_, index) => ({
    date: new Date(first + index * 86400000).toISOString().slice(0, 10),
    created: index === 0 ? 24 : 0,
    completed: index === 0 ? 3 : 0,
  }));
  return {
    scope,
    generatedAt: new Date().toISOString(),
    ...filters,
    buildingId: filters.buildingId ?? null,
    categoryId: filters.categoryId ?? null,
    timezone: 'UTC',
    summary: {
      totalRequests: 24,
      outstanding: 24,
      outstandingUrgent: 2,
      pendingAcceptance: scope === 'TECHNICIAN' ? 3 : 0,
      awaitingVerification: scope === 'TECHNICIAN' ? 0 : 24,
      awaitingAssignment: 0,
      activeWork: scope === 'TECHNICIAN' ? 24 : 0,
      resolved: 0,
      confirmed: 0,
      closed: 0,
    },
    resolutions: {
      completedRepairs: 3,
      repairSeconds: 3600,
      repairSamples: 3,
      firstResolutionSeconds: scope === 'TECHNICIAN' ? null : 7200,
      firstResolutionSamples: scope === 'TECHNICIAN' ? 0 : 2,
    },
    statuses: statuses.map((key) => ({
      key,
      count: key === (scope === 'TECHNICIAN' ? 'ASSIGNED' : 'OPEN') ? 24 : 0,
    })),
    categories: [{ id: 20, code: 'ELECTRICAL', name: 'Electrical', count: 24 }],
    buildings: [{ id: 10, code: 'SCI', name: 'Science Hall', count: 24 }],
    trends,
    workload:
      scope === 'ADMIN'
        ? [
            {
              technicianId: 2,
              name: 'Alex Technician',
              assigned: 2,
              inProgress: 2,
              onHold: 1,
              pendingAcceptance: 1,
              total: 5,
              totalTechnicians: 1,
            },
          ]
        : [],
  };
}
