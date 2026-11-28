import { baseApi } from '@/redux/api/baseApi';
import type {
  RequestOtpBody,
  RequestOtpResponse,
  SelectProfileBody,
  SessionResponse,
  VerifyOtpBody,
  VerifyOtpResponse,
} from '@/redux/api/auth/types';

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    requestOtp: build.mutation<RequestOtpResponse, RequestOtpBody>({
      query: (body) => ({ url: '/auth/otp', method: 'POST', body }),
    }),
    verifyOtp: build.mutation<VerifyOtpResponse, VerifyOtpBody>({
      query: (body) => ({ url: '/auth/verify', method: 'POST', body }),
    }),
    selectProfile: build.mutation<SessionResponse, SelectProfileBody>({
      query: (body) => ({ url: '/auth/profile', method: 'POST', body }),
    }),
    logout: build.mutation<{ ok: boolean }, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
  }),
});

export const { useRequestOtpMutation, useVerifyOtpMutation, useSelectProfileMutation, useLogoutMutation } = authApi;
