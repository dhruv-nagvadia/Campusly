import { createSlice, nanoid, type PayloadAction } from '@reduxjs/toolkit';

/** App-wide UI state: theme, toasts, collapsed sidebar. Server data never goes here. */

export type Theme = 'light' | 'dark';
/** The demo phone apps (src/apps): the same pages in a phone shell with bottom tabs instead of the sidebar. */
export type AppMode = 'family' | 'staff';
export type ToastTone = 'success' | 'info' | 'warning' | 'danger';

export interface Toast {
  id: string;
  tone: ToastTone;
  message: string;
}

export interface UiState {
  theme: Theme;
  sidebarCollapsed: boolean;
  toasts: Toast[];
  /** The academic year a person looks at in each school (flow 6). Missing means the Current year. */
  yearChoice: Record<string, string>;
  /** Set while the person uses one of the phone apps (opened from /app/family or /app/staff); null is the web app. */
  appMode: AppMode | null;
}

export const initialUiState: UiState = { theme: 'light', sidebarCollapsed: false, toasts: [], yearChoice: {}, appMode: null };

const slice = createSlice({
  name: 'ui',
  initialState: initialUiState,
  reducers: {
    themeSet(state, action: PayloadAction<Theme>) {
      state.theme = action.payload;
    },
    appModeSet(state, action: PayloadAction<AppMode | null>) {
      state.appMode = action.payload;
    },
    sidebarToggled(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    toastAdded: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts.push(action.payload);
        if (state.toasts.length > 4) state.toasts.shift();
      },
      prepare(message: string, tone: ToastTone = 'success') {
        return { payload: { id: nanoid(), tone, message } };
      },
    },
    yearChosen(state, action: PayloadAction<{ schoolId: string; yearId: string }>) {
      state.yearChoice = { ...state.yearChoice, [action.payload.schoolId]: action.payload.yearId };
    },
    toastRemoved(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
});

export const { themeSet, appModeSet, sidebarToggled, toastAdded, toastRemoved, yearChosen } = slice.actions;
export default slice.reducer;
