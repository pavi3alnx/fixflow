import { useQueryClient } from '@tanstack/react-query';
export function useRefreshOperations() {
  const cache = useQueryClient();
  return () =>
    Promise.all(
      ['requests', 'operations', 'notifications', 'catalog', 'analytics'].map(
        (key) => cache.invalidateQueries({ queryKey: [key] }),
      ),
    );
}
