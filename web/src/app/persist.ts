import { initialAuthFlowState } from '@/features/auth/authFlowSlice';
import { initialOnboardingState } from '@/features/onboarding/onboardingSlice';
import { initialNewSchoolState } from '@/features/schools/newSchoolSlice';
import { initialSessionState } from '@/features/session/sessionSlice';
import { initialUiState } from '@/features/ui/uiSlice';
import type { AppStore, RootState } from './store';

/**
 * Keeps the parts of the store that must survive a page refresh in localStorage.
 * Server data (the RTK Query cache) is NOT persisted: it is fetched again.
 */
const KEY = 'campusly.state.v1';
export const THEME_KEY = 'campusly.theme';

type Persisted = Pick<RootState, 'session' | 'authFlow' | 'onboarding' | 'newSchool' | 'ui'>;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadPersistedState(): Partial<RootState> {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Partial<Persisted>;
    return {
      session: { ...initialSessionState, ...p.session },
      authFlow: { ...initialAuthFlowState, ...p.authFlow },
      onboarding: { ...initialOnboardingState, ...p.onboarding },
      newSchool: { ...initialNewSchoolState, ...p.newSchool },
      // Toasts are never restored.
      ui: { ...initialUiState, ...p.ui, toasts: [] },
    } as Partial<RootState>;
  } catch {
    return {};
  }
}

export function persistStore(store: AppStore): () => void {
  let last = '';
  return store.subscribe(() => {
    const { session, authFlow, onboarding, newSchool, ui } = store.getState();
    const next = JSON.stringify({ session, authFlow, onboarding, newSchool, ui: { ...ui, toasts: [] } });
    if (next === last) return;
    last = next;
    try {
      storage()?.setItem(KEY, next);
      storage()?.setItem(THEME_KEY, ui.theme);
    } catch {
      /* private mode or full storage: the app still works for this tab */
    }
    document.documentElement.dataset.theme = ui.theme;
  });
}
