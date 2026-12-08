import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { session } from '../../../services/api-client';
import {
  categorySuggestionApi,
  type CategorySuggestion as Suggestion,
} from '../api/category-suggestion-api';

export function CategorySuggestion({
  description,
  categoryId,
  onApply,
}: {
  description: string;
  categoryId: number;
  onApply: (value: Suggestion) => void;
}) {
  const [result, setResult] = useState<{ value: Suggestion; text: string }>();
  const [pending, setPending] = useState(false);
  const [applied, setApplied] = useState(false);
  const [manual, setManual] = useState(false);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const controller = useRef<AbortController | undefined>(undefined);
  const current = useRef(description);
  current.current = description;
  const cancelPending = useCallback(() => {
    generation.current++;
    controller.current?.abort();
  }, []);
  useEffect(() => {
    cancelPending();
    setResult(undefined);
    setApplied(false);
    setManual(false);
    setFailed(false);
    setPending(false);
    return cancelPending;
  }, [description, cancelPending]);
  const eligible =
    description.trim().length >= 10 && description.length <= 10000;
  const visible = result?.text === description ? result.value : undefined;
  async function suggest() {
    const sequence = ++generation.current;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const token = session.token();
    const text = description;
    setPending(true);
    setFailed(false);
    setResult(undefined);
    setApplied(false);
    setManual(false);
    try {
      const value = await categorySuggestionApi.suggest(text, request.signal);
      if (
        sequence === generation.current &&
        current.current === text &&
        session.token() === token &&
        !request.signal.aborted
      )
        setResult({ value, text });
    } catch {
      if (
        sequence === generation.current &&
        !request.signal.aborted &&
        session.token() === token
      )
        setFailed(true);
    } finally {
      if (sequence === generation.current && !request.signal.aborted)
        setPending(false);
    }
  }
  return (
    <section
      className="category-suggestion"
      aria-label="Advisory category suggestion"
    >
      <h3>Need help choosing a category?</h3>
      <p className="hint">
        Optional ML suggestions use your description. You choose the final
        category; manual reporting always remains available.
      </p>
      <div className="reporter-actions">
        <Button
          type="button"
          variant="outline"
          disabled={!eligible || pending}
          onClick={() => void suggest()}
        >
          {pending ? 'Analyzing description...' : 'Suggest category'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setManual(true);
            document.getElementById('request-category')?.focus();
          }}
        >
          Choose category manually
        </Button>
      </div>
      {!eligible && (
        <p className="hint">
          Enter at least 10 characters in the description to request a
          suggestion.
        </p>
      )}
      <div role="status" aria-live="polite">
        {pending && <p>Analyzing description...</p>}
        {(failed || visible?.status === 'UNAVAILABLE') && (
          <p>
            Suggestions are currently unavailable. Choose a category manually
            and submit as usual.
          </p>
        )}
        {visible?.status === 'NO_SUGGESTION' && (
          <p>
            No suitable active category suggestion is available. Choose a
            category manually.
          </p>
        )}
        {visible?.status === 'LOW_CONFIDENCE' && (
          <p>Low-confidence result. Please choose a category manually.</p>
        )}
        {visible?.status === 'AVAILABLE' && visible.categoryId !== null && (
          <>
            <p>
              <strong>Suggested category: {visible.categoryName}</strong>
            </p>
            {visible.confidence !== null && (
              <p className="hint">
                ML model estimate: {(visible.confidence * 100).toFixed(1)}%.
                This is not a guarantee of correctness.
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={applied && categoryId === visible.categoryId}
              onClick={() => {
                onApply(visible);
                setApplied(true);
                setManual(false);
              }}
            >
              Apply suggestion
            </Button>
            {applied && categoryId === visible.categoryId && (
              <p>Suggestion applied. You can still choose another category.</p>
            )}
            {applied && categoryId !== visible.categoryId && (
              <p>
                Suggestion manually overridden. Your selected category will be
                submitted.
              </p>
            )}
          </>
        )}
        {manual && (
          <p>
            Manual selection is available in the maintenance category field.
          </p>
        )}
      </div>
    </section>
  );
}
