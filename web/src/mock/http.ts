import type { ApiErrorBody } from '@/api/dto/common';

/** Thrown by mock handlers; becomes a non-2xx response exactly like a real API error. */
export class HttpError extends Error {
  status: number;
  body: ApiErrorBody;
  constructor(status: number, code: string, message: string, extra?: Pick<ApiErrorBody, 'fields' | 'details'>) {
    super(message);
    this.status = status;
    this.body = { code, message, ...extra };
  }
}

export const badRequest = (code: string, message: string, fields?: Record<string, string>) =>
  new HttpError(400, code, message, { fields });
export const unauthorized = (code = 'UNAUTHORIZED', message = 'Please sign in to continue.') =>
  new HttpError(401, code, message);
export const forbidden = (code = 'FORBIDDEN', message = 'You do not have access to this.') =>
  new HttpError(403, code, message);
export const notFound = (message = 'Not found') => new HttpError(404, 'NOT_FOUND', message);
export const tooMany = (message: string, retryAfterSec: number) =>
  new HttpError(429, 'TOO_MANY_REQUESTS', message, { details: { retryAfterSec } });
