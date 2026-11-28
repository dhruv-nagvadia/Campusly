import { baseApi } from '@/redux/api/baseApi';
import type { AppNotification } from '@/redux/api/notifications/types';

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getNotifications: build.query<AppNotification[], void>({
      query: () => ({ url: '/notifications' }),
      providesTags: ['Notifications'],
    }),
    markNotificationRead: build.mutation<{ ok: boolean }, { id: string }>({
      query: (body) => ({ url: '/notifications/read', method: 'POST', body }),
      invalidatesTags: ['Notifications', 'Home'],
    }),
    markAllNotificationsRead: build.mutation<{ ok: boolean }, void>({
      query: () => ({ url: '/notifications/read-all', method: 'POST' }),
      invalidatesTags: ['Notifications', 'Home'],
    }),
  }),
});

export const { useGetNotificationsQuery, useMarkNotificationReadMutation, useMarkAllNotificationsReadMutation } =
  notificationsApi;
