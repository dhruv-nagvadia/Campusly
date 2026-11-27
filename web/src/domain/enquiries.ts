import { ENQUIRY_SOURCES, RTE_IMPORT_FIELDS, VISIT_SLOTS, type EnquiryStage, type RteImportKey } from './admissions';
import { daysBetween } from './academic';

/**
 * Flow 10 (enquiries, follow-ups, visits, fees, RTE import): small pure helpers and copy used by the screens and the mock server.
 * Brief: docs/flows/10-enquiry-registration-admission/0-requirements.md
 */

export const ENQUIRY_NOTE_MAX = 500;
export const NAME_MAX = 50;
export const PARENT_NAME_MAX = 100;

export const FOLLOW_UP_REQUIRED = 'Set the next follow-up';
export const FOLLOW_UP_PAST = 'The next follow-up cannot be in the past';
export const LOST_REASON_REQUIRED = 'Pick a reason for losing this enquiry';
export const REGISTERED_BY_REGISTRATION = 'Set by registration';
export const ADMISSIONS_CLOSED = 'Admissions are closed.';
export const ADMISSIONS_CLOSED_BANNER = 'Admissions are closed. The public enquiry link shows a closed message. The desk can still add enquiries.';
export const NO_CLASSES_IN_YEAR = (year: string): string => `No classes in ${year} yet.`;

/** The desk adds walk-in and phone enquiries; QR and Website come only from the public form. */
export const DESK_CHANNELS = ['Walk-in', 'Phone'] as const;

/** Sources a parent can pick on the public form ("how you heard about us"). */
export const PUBLIC_SOURCES = ENQUIRY_SOURCES.filter((s) => s !== 'Walk-in' && s !== 'QR at reception');

/** Stages that are finished: no more follow-ups, visits or notes. */
export const isClosedEnquiryStage = (stage: EnquiryStage): boolean => stage === 'lost' || stage === 'registered';

/* ---------- follow-up state ---------- */

export type DueState = 'overdue' | 'today' | 'later' | 'none';

export function dueState(next: string | undefined | null, today: string): DueState {
  if (!next) return 'none';
  if (next < today) return 'overdue';
  return next === today ? 'today' : 'later';
}

/** Whole days a follow-up is late (0 when it is not). */
export const overdueDays = (next: string | undefined | null, today: string): number => (next && next < today ? daysBetween(next, today) : 0);

/** "Follow up today", "Overdue 3 days" (screen 1 exact copy). */
export function dueLabel(state: DueState, days: number): string | null {
  if (state === 'today') return 'Follow up today';
  if (state === 'overdue') return `Overdue ${days} ${days === 1 ? 'day' : 'days'}`;
  return null;
}

/* ---------- visits ---------- */

/** "15:00" gives "3:00 pm". */
export function slotLabel(slot: string): string {
  const [h, m] = slot.split(':').map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export const isVisitSlot = (slot: string): boolean => (VISIT_SLOTS as readonly string[]).includes(slot);
export const SLOT_FULL = (booked: number, limit: number): string => `This slot is full (${booked} of ${limit}). Choose another slot.`;

/* ---------- share link ---------- */

export const SHARE_CLOSED = 'Admissions are closed: the link shows a closed message';

/* ---------- RTE import (screen 15) ---------- */

export const RTE_IMPORT_MAX_ROWS = 500;
export const RTE_ROUND_MAX = 9;
export const RTE_NO_SEAT = 'No RTE seat left';
export const RTE_FILE_ERROR = 'Choose an Excel (.xlsx) or CSV file';

const normalizeHeading = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Best guess for which RTE field a file heading is, or null. Exact label or alias, after dropping spaces and signs. */
export function guessRteField(heading: string): RteImportKey | null {
  const n = normalizeHeading(heading);
  if (!n) return null;
  const hit = RTE_IMPORT_FIELDS.find((f) => normalizeHeading(f.label) === n || (f.aliases as readonly string[]).includes(n));
  return hit?.key ?? null;
}

/** The first guess of every field from the headings. A column is used once. */
export function guessRteMapping(headers: readonly string[]): Record<RteImportKey, number | null> {
  const mapping = Object.fromEntries(RTE_IMPORT_FIELDS.map((f) => [f.key, null])) as Record<RteImportKey, number | null>;
  headers.forEach((h, i) => {
    const key = guessRteField(h);
    if (key && mapping[key] === null) mapping[key] = i;
  });
  return mapping;
}

export const RTE_TEMPLATE_CSV = `${RTE_IMPORT_FIELDS.map((f) => f.label).join(',')}\nAarav,Patel,14/08/2023,Male,Dinesh Patel,9876501234,SC,RTE/2027/0001\n`;
