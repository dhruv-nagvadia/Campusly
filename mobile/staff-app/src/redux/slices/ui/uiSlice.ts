import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { AlertKind, Language, ShowToastPayload, UiState } from '@/redux/slices/ui/types';

const initialState: UiState = {
  toast: null,
  language: 'en',
  alerts: { approvals: true, chat: true, notices: true, attendance: true, collection: true },
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toastShown: (state, action: PayloadAction<ShowToastPayload>) => {
      state.toast = { id: Date.now(), message: action.payload.message, tone: action.payload.tone ?? 'success' };
    },
    toastHidden: (state, action: PayloadAction<number>) => {
      if (state.toast?.id === action.payload) state.toast = null;
    },
    languageChanged: (state, action: PayloadAction<Language>) => {
      state.language = action.payload;
    },
    alertToggled: (state, action: PayloadAction<AlertKind>) => {
      state.alerts[action.payload] = !state.alerts[action.payload];
    },
  },
});

export const { toastShown, toastHidden, languageChanged, alertToggled } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
