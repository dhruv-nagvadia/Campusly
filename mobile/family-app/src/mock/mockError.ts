import type { MockError } from '@/mock/types';

export class MockHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }

  toResult(): MockError {
    return { status: this.status, data: { message: this.message } };
  }
}
