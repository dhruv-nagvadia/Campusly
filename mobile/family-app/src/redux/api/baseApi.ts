import { createApi } from '@reduxjs/toolkit/query/react';

import { mockBaseQuery } from '@/mock/mockBaseQuery';

/**
 * One API for the whole app; each feature adds its endpoints with injectEndpoints.
 * When the real server exists, swap mockBaseQuery for fetchBaseQuery({ baseUrl: API_BASE_URL }) when API_MODE is 'http'.
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: mockBaseQuery,
  tagTypes: [
    'Home',
    'Fees',
    'Diary',
    'Messages',
    'Chat',
    'Bus',
    'Results',
    'Attendance',
    'Calendar',
    'Pickup',
    'Notifications',
    'Child',
    'Settings',
    'Student',
  ],
  endpoints: () => ({}),
});
