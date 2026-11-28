import type { SessionUser } from '@/redux/api/auth/types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Same shape as fetchBaseQuery arguments, so switching to the real server changes nothing in the API slices. */
export interface MockRequest {
  url: string;
  method?: HttpMethod;
  body?: unknown;
  params?: Record<string, string>;
}

export interface MockError {
  status: number;
  data: { message: string };
}

export type MockHandler = (body: unknown, params: Record<string, string>) => unknown;

export interface DemoAccount {
  mobile: string;
  profiles: SessionUser[];
}
