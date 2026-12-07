import { useEffect, useState } from 'react';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { toApiError } from '../../../services/api-client';
export function useAuthForm<T extends FieldValues>(
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
) {
  const [error, setMessage] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (retryAt <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  function handleError(value: unknown) {
    const problem = toApiError(value);
    setMessage(problem.message);
    for (const field of fields)
      if (problem.fields[field])
        setError(field, { type: 'server', message: problem.fields[field] });
    if (problem.retryAfter) {
      setNow(Date.now());
      setRetryAt(Date.now() + problem.retryAfter * 1000);
    }
  }
  return {
    error,
    clearError: () => setMessage(''),
    handleError,
    retrySeconds: Math.max(0, Math.ceil((retryAt - now) / 1000)),
  };
}
