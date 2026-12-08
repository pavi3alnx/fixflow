import { api } from '../../../services/api-client';
export interface CategorySuggestion {
  status: 'AVAILABLE' | 'LOW_CONFIDENCE' | 'NO_SUGGESTION' | 'UNAVAILABLE';
  categoryId: number | null;
  categoryCode: string | null;
  categoryName: string | null;
  confidence: number | null;
  modelVersion: string | null;
}
export const categorySuggestionApi = {
  suggest: async (description: string, signal?: AbortSignal) =>
    (
      await api.post<CategorySuggestion>(
        '/api/ml/category-suggestion',
        { description },
        { signal },
      )
    ).data,
};
