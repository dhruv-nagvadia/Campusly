import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { SessionResponse } from '@/redux/api/auth/types';
import type { SessionState } from '@/redux/slices/session/types';

const initialState: SessionState = { token: null, user: null };

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    signedIn: (state, action: PayloadAction<SessionResponse>) => {
      state.token = action.payload.token;
      state.user = action.payload.user;
    },
    signedOut: () => initialState,
  },
});

export const { signedIn, signedOut } = sessionSlice.actions;
export const sessionReducer = sessionSlice.reducer;
