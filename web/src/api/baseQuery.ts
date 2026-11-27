import { fetchBaseQuery, type BaseQueryFn } from '@reduxjs/toolkit/query/react';
import { onboardingEnded, type WithOnboarding } from '@/features/onboarding/onboardingSlice';
import { sessionEnded, type EndedReason, type WithSession } from '@/features/session/sessionSlice';
import { GENERIC_ERROR, type ApiError } from './dto/common';

/**
 * The ONE place that decides how requests are sent.
 *  - VITE_API_MODE=mock (default): requests go to the simulated backend in src/mock (loaded lazily).
 *  - VITE_API_MODE=http: requests go to VITE_API_URL with fetch. Nothing else in the app changes.
 * Endpoints are written once against the REST contract (docs/rules/2-api-and-mock.md).
 */

export interface ApiRequest {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  params?: Record<string, unknown>;
}

type State = WithSession & WithOnboarding;

export const API_MODE: 'mock' | 'http' = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock';
const API_URL: string = import.meta.env.VITE_API_URL ?? '/api/v1';

/** "Chrome on Windows" style device label sent so the server can list and alert on devices. */
export function describeDevice(): { name: string; platform: string } {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows NT 10|Windows NT 11/.test(ua) ? 'Windows 11' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return { name: `${browser} on ${os}`, platform: 'Web' };
}

/**
 * Sign-up calls (/onboarding) carry the token of the verified number, not a sign-in token.
 * The one exception is the call that creates the organization: it also starts a session.
 */
const isOnboardingCall = (url: string) => url.startsWith('/onboarding');

function tokenFor(url: string, state: State): string | null {
  return isOnboardingCall(url) ? state.onboarding.token : state.session.token;
}

const httpQuery = fetchBaseQuery({
  baseUrl: API_URL,
  prepareHeaders: (headers) => {
    const d = describeDevice();
    headers.set('X-Device-Name', d.name);
    headers.set('X-Device-Platform', d.platform);
    return headers;
  },
});

const rawQuery: BaseQueryFn<ApiRequest | string, unknown, ApiError> = async (args, api, extra) => {
  const req: ApiRequest = typeof args === 'string' ? { url: args } : args;
  const token = tokenFor(req.url, api.getState() as State);

  if (API_MODE === 'mock') {
    const { handleMockRequest } = await import('@/mock');
    const res = await handleMockRequest({ ...req, token, device: describeDevice() });
    return 'error' in res ? { error: res.error } : { data: res.data };
  }

  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const res = await httpQuery({ url: req.url, method: req.method, body: req.body, params: req.params, headers }, api, extra);
  if (!res.error) return { data: res.data };
  const status = typeof res.error.status === 'number' ? res.error.status : 0;
  const data = res.error.data as Partial<ApiError['data']> | undefined;
  return {
    error: { status, data: { code: data?.code ?? 'NETWORK_ERROR', message: data?.message ?? GENERIC_ERROR, ...data } },
  };
};

/** Adds the "session ended" handling every authenticated screen relies on. */
export const apiBaseQuery: BaseQueryFn<ApiRequest | string, unknown, ApiError> = async (args, api, extra) => {
  const result = await rawQuery(args, api, extra);
  if (result.error?.status !== 401) return result;

  const url = typeof args === 'string' ? args : args.url;
  const state = api.getState() as State;
  if (isOnboardingCall(url)) {
    if (state.onboarding.token) api.dispatch(onboardingEnded());
  } else if (state.session.token) {
    const reason = (result.error.data.details?.reason as EndedReason | undefined) ?? 'signed_out';
    api.dispatch(sessionEnded(reason));
  }
  return result;
};
