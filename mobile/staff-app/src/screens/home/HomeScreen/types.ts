export interface TimetableRow {
  id: string;
  start: string;
  end: string;
  subject: string;
  detail: string;
  /** "Now" for the period running, "Next" for the one after it. */
  marker: 'Now' | 'Next' | null;
}
