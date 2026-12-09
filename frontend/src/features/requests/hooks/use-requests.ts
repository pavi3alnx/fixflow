import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { requestsApi } from '../api/requests-api';
import type {
  Attachment,
  Comment,
  HistoryEntry,
  Page,
  Reference,
  RequestFilters,
} from '../types';

export function useRequests(filters: RequestFilters) {
  return useQuery({
    queryKey: ['requests', 'list', filters],
    queryFn: ({ signal }) => requestsApi.list(filters, signal),
  });
}
export function useRequest(id: number) {
  return useQuery({
    queryKey: ['requests', id],
    queryFn: ({ signal }) => requestsApi.get(id, signal),
    enabled: Number.isSafeInteger(id) && id > 0,
  });
}
type SectionItems = {
  history: HistoryEntry;
  comments: Comment;
  attachments: Attachment;
};
export function useRequestPages<K extends keyof SectionItems>(
  id: number,
  kind: K,
) {
  return useInfiniteQuery({
    queryKey: ['requests', id, kind],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      requestsApi[kind](id, pageParam, signal) as Promise<
        Page<SectionItems[K]>
      >,
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
  });
}
export function useCatalog<T extends Reference = Reference>(
  resource: 'buildings' | 'rooms' | 'categories',
  buildingId?: number,
) {
  return useInfiniteQuery({
    queryKey: ['catalog', resource, buildingId],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      requestsApi.catalog<T>(resource, pageParam, buildingId, signal),
    enabled: resource !== 'rooms' || !!buildingId,
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
  });
}
export function useRefreshRequests() {
  const cache = useQueryClient();
  return () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: ['requests'] }),
      cache.invalidateQueries({ queryKey: ['notifications'] }),
      cache.invalidateQueries({ queryKey: ['analytics'] }),
    ]);
}
