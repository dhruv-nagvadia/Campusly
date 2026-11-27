/**
 * Shapes shared by every endpoint. These mirror what a real HTTP API returns, so the mock server
 * and a future backend are interchangeable (docs/rules/2-api-and-mock.md).
 */

/** Error body returned with a non-2xx status. `fields` maps a form field name to its message. */
export interface ApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
  /** Extra machine-readable details, e.g. { retryAfterSec: 900 }. */
  details?: Record<string, unknown>;
}

/** What RTK Query puts in `error` for a failed request. */
export interface ApiError {
  status: number;
  data: ApiErrorBody;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

export function isApiError(e: unknown): e is ApiError {
  return (
    typeof e === 'object' &&
    e !== null &&
    'status' in e &&
    'data' in e &&
    typeof (e as { data: unknown }).data === 'object' &&
    (e as { data: unknown }).data !== null &&
    'code' in ((e as { data: object }).data as object)
  );
}

/** Message for an unknown failure (network down, server error). */
export const GENERIC_ERROR = 'Something went wrong. Please try again.';

/** Best human message from any thrown value. */
export function errorMessage(e: unknown): string {
  return isApiError(e) ? e.data.message : GENERIC_ERROR;
}

export function errorCode(e: unknown): string | undefined {
  return isApiError(e) ? e.data.code : undefined;
}
