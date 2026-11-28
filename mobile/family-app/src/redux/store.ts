import { configureStore } from '@reduxjs/toolkit';

import { baseApi } from '@/redux/api/baseApi';
import { sessionReducer } from '@/redux/slices/session/sessionSlice';
import { uiReducer } from '@/redux/slices/ui/uiSlice';

export const store = configureStore({
  reducer: {
    session: sessionReducer,
    ui: uiReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  middleware: (getDefault) => getDefault().concat(baseApi.middleware),
});
