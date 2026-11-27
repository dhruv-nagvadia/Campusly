import { configureStore } from '@reduxjs/toolkit';

import { baseApi } from '@/redux/api/baseApi';
import { sessionReducer } from '@/redux/slices/session/sessionSlice';

export const store = configureStore({
  reducer: {
    session: sessionReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  middleware: (getDefault) => getDefault().concat(baseApi.middleware),
});
