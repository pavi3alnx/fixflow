import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CategorySuggestion } from '../features/requests/components/category-suggestion';
import {
  categorySuggestionApi,
  type CategorySuggestion as Suggestion,
} from '../features/requests/api/category-suggestion-api';
import { RequestForm } from '../features/requests/components/request-form';
import { requestsApi } from '../features/requests/api/requests-api';
import { ApiError, session } from '../services/api-client';
import { request, category, building, room, page } from './reporter-fixtures';
const available: Suggestion = {
  status: 'AVAILABLE',
  categoryId: 987,
  categoryCode: 'PLUMBING',
  categoryName: 'Water maintenance',
  confidence: 0.72,
  modelVersion: 'ff13-test',
};
function Harness() {
  const [description, setDescription] = useState(
    'Water is leaking from a sink pipe',
  );
  const [id, setId] = useState(20);
  return (
    <>
      <label>
        Description
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label>
        Maintenance category
        <select
          id="request-category"
          value={id}
          onChange={(e) => setId(Number(e.target.value))}
        >
          <option value={20}>Electrical</option>
          <option value={987}>Plumbing</option>
        </select>
      </label>
      <CategorySuggestion
        description={description}
        categoryId={id}
        onApply={(value) => setId(value.categoryId!)}
      />
    </>
  );
}
function view(node = <Harness />) {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={cache}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  session.setToken('ml-test-token');
  vi.spyOn(categorySuggestionApi, 'suggest').mockResolvedValue(available);
});
afterEach(() => {
  session.setToken(null);
  vi.restoreAllMocks();
});
it('aborts the latest inference when unmounted and ignores its late response', async () => {
  let finish!: (value: Suggestion) => void;
  vi.mocked(categorySuggestionApi.suggest).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const apply = vi.fn();
  const { unmount } = render(
    <CategorySuggestion
      description="Water is leaking from a sink pipe"
      categoryId={20}
      onApply={apply}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  const signal = vi.mocked(categorySuggestionApi.suggest).mock.calls[0][1];
  expect(signal?.aborted).toBe(false);
  unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(available));
  expect(apply).not.toHaveBeenCalled();
});
it('requests explicitly and never overwrites manual selection on arrival', async () => {
  const user = view();
  expect(categorySuggestionApi.suggest).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  expect(
    await screen.findByText('Suggested category: Water maintenance'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Maintenance category')).toHaveValue('20');
  expect(screen.getByText(/ML model estimate: 72.0%/)).toBeInTheDocument();
});
it('applies only on acceptance and allows a subsequent manual override', async () => {
  const user = view();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  await user.click(
    await screen.findByRole('button', { name: 'Apply suggestion' }),
  );
  expect(screen.getByLabelText('Maintenance category')).toHaveValue('987');
  await user.selectOptions(screen.getByLabelText('Maintenance category'), '20');
  expect(
    screen.getByText(/Suggestion manually overridden/),
  ).toBeInTheDocument();
});
it.each(['LOW_CONFIDENCE', 'NO_SUGGESTION', 'UNAVAILABLE'] as const)(
  'keeps manual selection usable for %s',
  async (status) => {
    vi.mocked(categorySuggestionApi.suggest).mockResolvedValue({
      ...available,
      status,
      categoryId: null,
    });
    const user = view();
    await user.click(screen.getByRole('button', { name: 'Suggest category' }));
    await waitFor(() =>
      expect(categorySuggestionApi.suggest).toHaveBeenCalled(),
    );
    expect(
      screen.queryByRole('button', { name: 'Apply suggestion' }),
    ).not.toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText('Maintenance category'),
      '987',
    );
    expect(screen.getByLabelText('Maintenance category')).toHaveValue('987');
  },
);
it('handles transport failure without a fake OTHER suggestion', async () => {
  vi.mocked(categorySuggestionApi.suggest).mockRejectedValue(
    new ApiError('Offline', 503),
  );
  const user = view();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  expect(
    await screen.findByText(/Suggestions are currently unavailable/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/OTHER/)).not.toBeInTheDocument();
  expect(screen.getByLabelText('Maintenance category')).toBeEnabled();
});
it('shows loading and blocks duplicate inference requests', async () => {
  vi.mocked(categorySuggestionApi.suggest).mockReturnValue(
    new Promise(() => {}),
  );
  const user = view();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  expect(
    screen.getByRole('button', { name: 'Analyzing description...' }),
  ).toBeDisabled();
  expect(screen.getByLabelText('Maintenance category')).toBeEnabled();
  expect(categorySuggestionApi.suggest).toHaveBeenCalledTimes(1);
});
it('aborts changed-description requests and ignores late out-of-order responses', async () => {
  let old!: (value: Suggestion) => void;
  let newer!: (value: Suggestion) => void;
  vi.mocked(categorySuggestionApi.suggest)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          old = resolve;
        }),
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          newer = resolve;
        }),
    );
  const user = view();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  const signal = vi.mocked(categorySuggestionApi.suggest).mock.calls[0][1];
  await user.type(screen.getByLabelText('Description'), ' near the library');
  expect(signal?.aborted).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  await act(async () => newer({ ...available, categoryName: 'New result' }));
  expect(
    await screen.findByText('Suggested category: New result'),
  ).toBeInTheDocument();
  await act(async () => old(available));
  expect(
    screen.queryByText('Suggested category: Water maintenance'),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText('Suggested category: New result'),
  ).toBeInTheDocument();
});
it('invalidates an already displayed prediction when text changes', async () => {
  const user = view();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  await screen.findByRole('button', { name: 'Apply suggestion' });
  await user.type(screen.getByLabelText('Description'), ' with more context');
  expect(
    screen.queryByRole('button', { name: 'Apply suggestion' }),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText('Maintenance category')).toHaveValue('20');
});
it('validates sufficient input without calling inference on every keystroke', async () => {
  const user = view();
  await user.clear(screen.getByLabelText('Description'));
  await user.type(screen.getByLabelText('Description'), 'short');
  expect(
    screen.getByRole('button', { name: 'Suggest category' }),
  ).toBeDisabled();
  expect(categorySuggestionApi.suggest).not.toHaveBeenCalled();
  await user.click(
    screen.getByRole('button', { name: 'Choose category manually' }),
  );
  expect(screen.getByLabelText('Maintenance category')).toHaveFocus();
});
it('ignores prediction responses after the authentication token changes', async () => {
  let finish!: (value: Suggestion) => void;
  vi.mocked(categorySuggestionApi.suggest).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const user = view();
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  session.setToken(null);
  await act(async () => finish(available));
  expect(
    screen.queryByRole('button', { name: 'Apply suggestion' }),
  ).not.toBeInTheDocument();
});
function catalogs() {
  vi.spyOn(requestsApi, 'catalog').mockImplementation(
    async (resource) =>
      page(
        resource === 'categories'
          ? [
              category,
              {
                id: 987,
                code: 'PLUMBING',
                name: 'Water maintenance',
                active: true,
              },
            ]
          : resource === 'buildings'
            ? [building]
            : [room],
      ) as never,
  );
}
it('preserves the saved category in edit mode until explicit application and submits the real mapped ID', async () => {
  catalogs();
  const submit = vi.fn().mockResolvedValue(undefined);
  const user = view(<RequestForm existing={request} onSubmit={submit} />);
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  await screen.findByRole('button', { name: 'Apply suggestion' });
  expect(screen.getByLabelText('Maintenance category')).toHaveValue('20');
  await user.click(screen.getByRole('button', { name: 'Apply suggestion' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: 987,
        suggestedPriority: request.suggestedPriority,
        description: request.description,
      }),
    ),
  );
});
it('submits a valid manual request while suggestions are unavailable', async () => {
  catalogs();
  vi.mocked(categorySuggestionApi.suggest).mockRejectedValue(
    new ApiError('Offline', 503),
  );
  const submit = vi.fn().mockResolvedValue(undefined);
  const user = view(<RequestForm existing={request} onSubmit={submit} />);
  await user.click(screen.getByRole('button', { name: 'Suggest category' }));
  await screen.findByText(/Suggestions are currently unavailable/);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: 20,
        suggestedPriority: request.suggestedPriority,
      }),
    ),
  );
});
