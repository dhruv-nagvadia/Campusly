import { isApiError } from '@/api/dto/common';

/** Field messages of a failed request ("fields" in the error body), or an empty object. */
export function applyServerFields(e: unknown): Record<string, string> {
  return isApiError(e) && e.data.fields ? e.data.fields : {};
}
