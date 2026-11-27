import type { BaseQueryFn } from '@reduxjs/toolkit/query';

import { handleRequest } from '@/mock/handlers';
import { MockHttpError } from '@/mock/mockError';
import type { MockError, MockRequest } from '@/mock/types';
import { MOCK_DELAY_MS } from '@/utils/Constants';

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(() => resolve(), ms);
  });

export const mockBaseQuery: BaseQueryFn<MockRequest, unknown, MockError> = async (request) => {
  await wait(MOCK_DELAY_MS);
  try {
    return { data: handleRequest(request) };
  } catch (error) {
    if (error instanceof MockHttpError) return { error: error.toResult() };
    return { error: { status: 500, data: { message: 'Something went wrong. Please try again.' } } };
  }
};
