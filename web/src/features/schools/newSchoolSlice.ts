import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { SchoolPlanChoice } from '@/api/dto/billing';
import type { SchoolDetailsInput } from '@/api/dto/school';
import { sessionCleared, sessionEnded, sessionStarted } from '@/features/session/sessionSlice';

/**
 * Flow 4 wizard state: what was typed on the New school steps so far. Kept in the store (and saved
 * with it) so Back and a page refresh do not lose entries. Cleared when the school is created or the
 * person signs out. The server is only called at the end (Create school).
 */

export type NewSchoolBasics = Pick<SchoolDetailsInput, 'name' | 'code' | 'city' | 'address' | 'district' | 'state' | 'pin' | 'phone' | 'email' | 'logoName'>;
export type NewSchoolProfile = Pick<SchoolDetailsInput, 'ranges' | 'management' | 'campus' | 'intake'>;
export type NewSchoolIdentifiers = Pick<SchoolDetailsInput, 'udise' | 'affiliationNo' | 'schoolCode' | 'recognitionNo' | 'recognitionDate'>;

export interface NewSchoolState {
  basics: NewSchoolBasics | null;
  profile: NewSchoolProfile | null;
  identifiers: NewSchoolIdentifiers | null;
  /** The plan chosen on the Plan step (flow 4 billing). */
  plan: SchoolPlanChoice | null;
  /** Set when the person changed the year start month on the Review step; null means "use the board default". */
  yearStartMonth: number | null;
}

export const initialNewSchoolState: NewSchoolState = { basics: null, profile: null, identifiers: null, plan: null, yearStartMonth: null };

const slice = createSlice({
  name: 'newSchool',
  initialState: initialNewSchoolState,
  reducers: {
    basicsSaved(state, action: PayloadAction<NewSchoolBasics>) {
      state.basics = action.payload;
    },
    profileSaved(state, action: PayloadAction<NewSchoolProfile>) {
      state.profile = action.payload;
    },
    identifiersSaved(state, action: PayloadAction<NewSchoolIdentifiers>) {
      state.identifiers = action.payload;
    },
    planSaved(state, action: PayloadAction<SchoolPlanChoice>) {
      state.plan = action.payload;
    },
    yearStartMonthChanged(state, action: PayloadAction<number | null>) {
      state.yearStartMonth = action.payload;
    },
    newSchoolCleared() {
      return initialNewSchoolState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sessionCleared, () => initialNewSchoolState)
      .addCase(sessionEnded, () => initialNewSchoolState)
      .addCase(sessionStarted, () => initialNewSchoolState);
  },
});

export const { basicsSaved, profileSaved, identifiersSaved, planSaved, yearStartMonthChanged, newSchoolCleared } = slice.actions;
export default slice.reducer;
