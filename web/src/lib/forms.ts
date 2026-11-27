import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { isApiError } from '@/api/dto/common';

/**
 * Show server-side field errors (ApiError.data.fields) on the form. Returns true when at least one
 * field message was applied, so the caller knows whether to show a general error as well.
 */
export function applyFieldErrors<T extends FieldValues>(e: unknown, setError: UseFormSetError<T>): boolean {
  if (!isApiError(e) || !e.data.fields) return false;
  let applied = false;
  for (const [name, message] of Object.entries(e.data.fields)) {
    setError(name as Path<T>, { type: 'server', message });
    applied = true;
  }
  return applied;
}

/** "15 minutes" / "1 minute" / "40 seconds" for lock and rate-limit messages. */
export function waitText(seconds: number): string {
  if (seconds >= 60) {
    const m = Math.ceil(seconds / 60);
    return `${m} minute${m === 1 ? '' : 's'}`;
  }
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
}

export function retryAfter(e: unknown): number | undefined {
  return isApiError(e) && typeof e.data.details?.retryAfterSec === 'number' ? e.data.details.retryAfterSec : undefined;
}
