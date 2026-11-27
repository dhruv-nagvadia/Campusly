import type { MockError } from '@/mock/types';

const isApiError = (error: unknown): error is MockError =>
  typeof error === 'object' && error !== null && 'data' in error && typeof (error as MockError).data?.message === 'string';

export const getErrorMessage = (error: unknown): string =>
  isApiError(error) ? error.data.message : 'Something went wrong. Please try again.';
