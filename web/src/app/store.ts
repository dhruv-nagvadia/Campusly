import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { baseApi } from '@/api/baseApi';
import '@/api/endpoints/auth';
import '@/api/endpoints/onboarding';
import authFlow from '@/features/auth/authFlowSlice';
import onboarding from '@/features/onboarding/onboardingSlice';
import newSchool from '@/features/schools/newSchoolSlice';
import session from '@/features/session/sessionSlice';
import ui from '@/features/ui/uiSlice';

/**
 * The Redux store. Server data lives in RTK Query's cache under `api`; `session`, `authFlow`, `onboarding`, `newSchool` and
 * `ui` are small hand-written slices. Add a feature slice here only for state the server does not own.
 */
const rootReducer = combineReducers({
  [baseApi.reducerPath]: baseApi.reducer,
  session,
  authFlow,
  onboarding,
  newSchool,
  ui,
});

export type RootState = ReturnType<typeof rootReducer>;

export function createAppStore(preloadedState?: Partial<RootState>) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: preloadedState as RootState | undefined,
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore['dispatch'];
