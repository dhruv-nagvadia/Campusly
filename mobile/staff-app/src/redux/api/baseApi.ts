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
    'Badges',
    'Attendance',
    'SchoolAttendance',
    'Approvals',
    'Collection',
    'Receipts',
    'MyAttendance',
    'Leaves',
    'Notices',
    'Notifications',
    'Homework',
    'Chat',
    'Timetable',
    'Trip',
  ],
  endpoints: () => ({}),
});
