import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { SessionDto, WorkspaceDto } from '@/api/dto/auth';

/**
 * Who is signed in. `token` is sent with every API call; `data` is the latest session snapshot
 * returned by the server (workspaces, consent state, ...). A real backend returns the same shape.
 */

export type EndedReason = 'idle' | 'signed_out' | 'everywhere' | 'admin';

export interface SessionState {
  token: string | null;
  data: SessionDto | null;
  /** Why the last session ended; read by the "Session expired" screen. */
  endedReason: EndedReason | null;
}

export const initialSessionState: SessionState = { token: null, data: null, endedReason: null };

const slice = createSlice({
  name: 'session',
  initialState: initialSessionState,
  reducers: {
    sessionStarted(state, action: PayloadAction<{ token: string; session: SessionDto }>) {
      state.token = action.payload.token;
      state.data = action.payload.session;
      state.endedReason = null;
    },
    sessionUpdated(state, action: PayloadAction<SessionDto>) {
      state.data = action.payload;
    },
    /** The server ended the session (idle, other device, admin). */
    sessionEnded(state, action: PayloadAction<EndedReason>) {
      state.token = null;
      state.data = null;
      state.endedReason = action.payload;
    },
    /** The person signed out on purpose. */
    sessionCleared(state) {
      state.token = null;
      state.data = null;
      state.endedReason = null;
    },
  },
});

export const { sessionStarted, sessionUpdated, sessionEnded, sessionCleared } = slice.actions;
export default slice.reducer;

/* ---------- selectors (take the root state shape they need) ---------- */

export interface WithSession {
  session: SessionState;
}

export const selectToken = (s: WithSession) => s.session.token;
export const selectSession = (s: WithSession) => s.session.data;
export const selectActiveWorkspace = (s: WithSession): WorkspaceDto | null => {
  const d = s.session.data;
  return d?.workspaces.find((w) => w.id === d.activeWorkspaceId) ?? null;
};
