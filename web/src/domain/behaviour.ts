import type { NoteCategory } from '@/api/dto/diary';
import type { NoteStatus } from '@/api/dto/diaryNotes';
import { behaviourPointOf } from './diaryNotes';

/**
 * Flow 14b-III rules of the behaviour log (BL1 to BL5): points are derived from Sent notes at read time and never stored. Sent Appreciation +1,
 * Sent Behaviour -1, every other category and every other status 0 (BR-30-06). Pure functions shared by the screens, the mock server and the
 * report card remarks of Flow 15 (`behaviourOf`, BL4). Points are for staff only: never shown to a parent or a student.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14b-diary.md (3.8, 4 BL1 to BL5, section 22).
 */

/** Each list ("Most appreciated", "Behaviour concerns") shows up to this many students (BL3). */
export const LIST_LIMIT = 10;
/** A student with this many Behaviour notes or more in the period is tagged "Repeated". */
export const REPEATED_FROM = 2;
export const STAFF_ONLY = 'Points are for staff only.';

export const LOG_OFF_TEXT = 'The behaviour log is switched off. The Principal can turn it on in the Diary rules.';
export const NOT_ALLOWED_TEXT = 'Only the class teacher, the coordinators, the Vice Principal and the Principal can open the behaviour log.';
export const PERIOD_BOTH = 'Choose a term or a month, not both.';

/** One Sent or other note as the log reads it. `day` is the school day the note was sent (yyyy-mm-dd). */
export interface BehaviourFact {
  noteId: string;
  studentId: string;
  yearId: string;
  category: NoteCategory;
  status: NoteStatus;
  day: string;
}

/** Inclusive days; a missing end is open. */
export interface BehaviourWindow {
  from?: string | undefined;
  to?: string | undefined;
}

export interface BehaviourTotals {
  appreciation: number;
  behaviour: number;
  points: number;
}

export const isRepeated = (behaviour: number): boolean => behaviour >= REPEATED_FROM;

/** The point of one note: +1, -1 or 0 (only a Sent note counts). */
export const pointOf = (f: Pick<BehaviourFact, 'category' | 'status'>): number => behaviourPointOf(f.category, f.status);

export const inWindow = (day: string, w: BehaviourWindow | undefined): boolean => !w || ((!w.from || day >= w.from) && (!w.to || day <= w.to));

/** A fact that gives a point: a Sent Appreciation or a Sent Behaviour note. */
export const counts = (f: Pick<BehaviourFact, 'category' | 'status'>): boolean => pointOf(f) !== 0;

export function totalsOf(facts: readonly Pick<BehaviourFact, 'category' | 'status'>[]): BehaviourTotals {
  let appreciation = 0;
  let behaviour = 0;
  for (const f of facts) {
    if (f.status !== 'sent') continue;
    if (f.category === 'appreciation') appreciation += 1;
    else if (f.category === 'behaviour') behaviour += 1;
  }
  return { appreciation, behaviour, points: appreciation - behaviour };
}

export interface BehaviourSummary extends BehaviourTotals {
  studentId: string;
  yearId: string;
  /** Every Sent note of the student in the window (all categories), oldest first, each with its point. */
  notes: (BehaviourFact & { point: number })[];
}

/**
 * The hook of the report card remarks screen (BL4): points and the Sent notes of one student in a year, for the whole year or one window
 * (a term, a month). Withdrawn, Returned and Awaiting notes give nothing and are not listed. The caller must respect the school's
 * "Behaviour log" switch and who may see points; the mock wrapper `behaviourOfStudent` does both.
 */
export function behaviourOf(facts: readonly BehaviourFact[], studentId: string, yearId: string, window?: BehaviourWindow): BehaviourSummary {
  const notes = facts
    .filter((f) => f.studentId === studentId && f.yearId === yearId && f.status === 'sent' && inWindow(f.day, window))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.noteId < b.noteId ? -1 : 1))
    .map((f) => ({ ...f, point: pointOf(f) }));
  return { studentId, yearId, ...totalsOf(notes), notes };
}

/** Totals per student (only counted notes, inside the window). */
export function tallyByStudent(facts: readonly BehaviourFact[], window?: BehaviourWindow): Map<string, BehaviourTotals> {
  const by = new Map<string, BehaviourFact[]>();
  for (const f of facts) {
    if (f.status !== 'sent' || !counts(f) || !inWindow(f.day, window)) continue;
    by.set(f.studentId, [...(by.get(f.studentId) ?? []), f]);
  }
  return new Map([...by.entries()].map(([id, list]) => [id, totalsOf(list)]));
}

export interface RankRow extends BehaviourTotals {
  studentId: string;
  name: string;
}

const byName = (a: RankRow, b: RankRow): number => a.name.localeCompare(b.name, 'en');

/** "Most appreciated": students with at least one Appreciation note, most notes first, then the better points, then name. */
export function mostAppreciated<T extends RankRow>(rows: readonly T[], limit = LIST_LIMIT): T[] {
  return rows
    .filter((r) => r.appreciation > 0)
    .sort((a, b) => b.appreciation - a.appreciation || b.points - a.points || byName(a, b))
    .slice(0, limit);
}

/** "Behaviour concerns": students with at least one Behaviour note, most notes first (the repeated ones lead), then the lower points, then name. */
export function behaviourConcerns<T extends RankRow>(rows: readonly T[], limit = LIST_LIMIT): T[] {
  return rows
    .filter((r) => r.behaviour > 0)
    .sort((a, b) => b.behaviour - a.behaviour || a.points - b.points || byName(a, b))
    .slice(0, limit);
}

/* ---------- periods ---------- */

export const monthOfDay = (day: string): string => day.slice(0, 7);
export const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** Every month from `from` to `to` (yyyy-mm, both included), oldest first. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
/** "October 2026" from yyyy-mm. */
export const monthTitle = (month: string): string => `${MONTHS[Number(month.slice(5, 7)) - 1] ?? ''} ${month.slice(0, 4)}`;

/** The window a month or a term means; both given is a mistake the caller reports (`PERIOD_BOTH`). */
export function windowOf(q: { month?: string | undefined; term?: { start: string; end: string } | undefined }): BehaviourWindow | undefined {
  if (q.month) return { from: `${q.month}-01`, to: `${q.month}-31` };
  if (q.term) return { from: q.term.start, to: q.term.end };
  return undefined;
}

/** Messages for a bad period query: the field name and the text, or null when it is fine. */
export function checkPeriod(q: { month?: string | undefined; termId?: string | undefined }, termIds: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (q.month && q.termId) out.month = PERIOD_BOTH;
  else if (q.month && !isMonth(q.month)) out.month = 'Choose a month.';
  else if (q.termId && !termIds.includes(q.termId)) out.termId = 'Choose a term of this year.';
  return out;
}
