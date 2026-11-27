/**
 * Flow 15a-2: the pure rules of the date sheet, hall tickets and the family Exams tab. Checks of a paper row (R17), suggested dates (R18), the
 * countdown (R25), the texts of the messages (section 7 of the brief), the urgent test (R22) and the CSV of the lists. No database here; the mock
 * server (`src/mock/examSheet*.ts`) and the pages share these functions and sentences.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md (4 R17 to R38, section 21 "15a-2 contract").
 */
import { calAddDays, calDaysBetween, shortDate } from './calendar';
import { weekDayName } from './academic';

/* ---------- limits and defaults ---------- */

export const PAPER_ROOM_MAX = 40;
export const SYLLABUS_TEXT_MAX = 600;
export const SYLLABUS_CHAPTERS_MAX = 40;
export const SHORT_NOTICE_REASON_MIN = 5;
export const SHORT_NOTICE_REASON_MAX = 200;
export const CHANGE_REASON_MAX = 200;
/** How long a paper that changed shows the "Changed" tag with the old value (R25). */
export const CHANGED_TAG_DAYS = 14;
/** A change this close to the paper (old or new date) is urgent: sent at once, ignoring quiet hours (R22). */
export const URGENT_HOURS = 24;
/** Suggest dates: the usual start, the length of a paper and the second sitting of a day (Q19). */
export const SUGGEST_START = '09:00';
export const SUGGEST_SECOND_START = '13:00';
export const SUGGEST_MINUTES = 120;
export const SUGGEST_MINUTES_BOARD = 180;
export const TICKET_LOG_MAX = 20;

/* ---------- times and dates ---------- */

export const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number): string => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** The reporting time: the start minus the minutes of the settings, never before 00:00. */
export const reportingFor = (start: string, minutes: number): string => fromMin(Math.max(0, toMin(start) - minutes));
/** "Wed". */
export const dayShort = (date: string): string => weekDayName(date);
/** "Wed 9 Dec". */
export const dayAndDate = (date: string): string => `${dayShort(date)} ${shortDate(date)}`;
/** The moment a paper starts (school time); the start of the day when there is no time yet. */
export const paperStartAt = (date: string, start: string | null | undefined): number => Date.parse(`${date}T${start && isTime(start) ? start : '00:00'}:00+05:30`);
export const dayStartAt = (date: string): number => Date.parse(`${date}T00:00:00+05:30`);

/** Is a change urgent: a paper that starts less than 24 hours from now, on its old or its new date and time (R22). */
export function isUrgentChange(now: number, before: { date: string | null; start: string | null }, after: { date: string | null; start: string | null }): boolean {
  for (const p of [before, after]) {
    if (!p.date) continue;
    const at = paperStartAt(p.date, p.start);
    if (at >= now && at - now < URGENT_HOURS * 3_600_000) return true;
  }
  return false;
}

/* ---------- paper checks (R17) ---------- */

export type PaperCheckCode = 'ok' | 'no_date' | 'day_off' | 'outside_year' | 'two_on_day' | 'time_clash' | 'outside_exam' | 'no_teacher';
export type PaperCheckState = 'ok' | 'warn' | 'fail';
export interface PaperCheck {
  state: PaperCheckState;
  code: PaperCheckCode;
  text: string;
}
export const CHECK_OK: PaperCheck = { state: 'ok', code: 'ok', text: 'OK' };

export interface CheckPaperInput {
  id: string;
  subject: string;
  date: string | null;
  start: string | null;
  end: string | null;
  noTeacher: boolean;
}

export interface CheckContext {
  /** Why the school does not work on this date ("Holiday: Diwali", "Weekly off", "No teaching: Sports Day"), or null for a working day. */
  dayOff: (date: string) => string | null;
  /** The year the exam belongs to; a date outside it fails. */
  yearStart: string;
  yearEnd: string;
  /** The dates of the exam, when it has them (a date outside is a warning only). */
  exam: { from: string | null; to: string | null };
  /** Two papers of the class may share a day when their times do not overlap. */
  allowTwo: boolean;
}

const overlap = (a: CheckPaperInput, b: CheckPaperInput): boolean => !!a.start && !!a.end && !!b.start && !!b.end && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);

/** All checks of every paper row of ONE class, by paper id. A row with nothing wrong has `[CHECK_OK]`. */
export function checkPapers(rows: readonly CheckPaperInput[], ctx: CheckContext): Record<string, PaperCheck[]> {
  const out: Record<string, PaperCheck[]> = {};
  for (const r of rows) {
    const list: PaperCheck[] = [];
    if (!r.date) list.push({ state: 'warn', code: 'no_date', text: 'No date yet' });
    else {
      if (r.date < ctx.yearStart || r.date > ctx.yearEnd) list.push({ state: 'fail', code: 'outside_year', text: 'Outside the academic year' });
      else {
        const off = ctx.dayOff(r.date);
        if (off) list.push({ state: 'fail', code: 'day_off', text: off });
      }
      const same = rows.filter((o) => o.id !== r.id && o.date === r.date);
      const clash = same.find((o) => overlap(r, o));
      if (clash) list.push({ state: 'fail', code: 'time_clash', text: `Time clash with ${clash.subject}` });
      else if (same.length > 0 && !(ctx.allowTwo && same.every((o) => !!o.start && !!o.end && !!r.start && !!r.end))) list.push({ state: 'fail', code: 'two_on_day', text: 'Two papers on one day' });
      const { from, to } = ctx.exam;
      if (from && to && (r.date < from || r.date > to)) list.push({ state: 'warn', code: 'outside_exam', text: 'Outside the exam dates' });
    }
    if (r.noTeacher) list.push({ state: 'warn', code: 'no_teacher', text: 'No teacher allotted' });
    out[r.id] = list.length > 0 ? list : [CHECK_OK];
  }
  return out;
}

/** The one chip of a row: the first failure, else the first warning, else OK. */
export const rowCheck = (list: readonly PaperCheck[]): PaperCheck => list.find((c) => c.state === 'fail') ?? list.find((c) => c.state === 'warn') ?? CHECK_OK;

/* ---------- suggested dates (R18) ---------- */

export interface SuggestInput {
  /** The papers in the order they should be sat. */
  papers: readonly { id: string; name: string }[];
  /** Teaching dates of the exam range, ascending (the caller removes weekly offs, holidays and no-teaching events). */
  days: readonly string[];
  twoPapersADay: boolean;
  start: string;
  minutes: number;
}
export interface SuggestRow {
  paperId: string;
  date: string;
  start: string;
  end: string;
}
export interface SuggestOutput {
  rows: SuggestRow[];
  unplaced: { id: string; name: string }[];
}

export function suggestSchedule(i: SuggestInput): SuggestOutput {
  const slots: { date: string; start: string }[] = [];
  for (const d of i.days) {
    slots.push({ date: d, start: i.start });
    if (i.twoPapersADay) slots.push({ date: d, start: toMin(SUGGEST_SECOND_START) >= toMin(i.start) + i.minutes ? SUGGEST_SECOND_START : fromMin(toMin(i.start) + i.minutes + 60) });
  }
  const rows: SuggestRow[] = [];
  const unplaced: { id: string; name: string }[] = [];
  i.papers.forEach((p, n) => {
    const slot = slots[n];
    if (!slot || toMin(slot.start) + i.minutes >= 24 * 60) unplaced.push({ id: p.id, name: p.name });
    else rows.push({ paperId: p.id, date: slot.date, start: slot.start, end: fromMin(toMin(slot.start) + i.minutes) });
  });
  return { rows, unplaced };
}

/* ---------- countdown (R25) ---------- */

export type CountdownState = 'before' | 'today' | 'started' | 'over';
export interface Countdown {
  state: CountdownState;
  days: number;
  text: string;
}

/** "5 days to go" counted from today to the first paper in calendar days, "Today" on the day, "Started" while papers remain, "Over" after the last. */
export function countdown(today: string, first: string, last: string): Countdown {
  if (today > last) return { state: 'over', days: 0, text: 'Over' };
  if (today === first) return { state: 'today', days: 0, text: 'Today' };
  if (today > first) return { state: 'started', days: 0, text: 'Started' };
  const days = calDaysBetween(today, first);
  return { state: 'before', days, text: days === 1 ? '1 day to go' : `${days} days to go` };
}

/** The days between today and the first paper; negative when it has started. */
export const daysToFirst = (today: string, first: string): number => calDaysBetween(today, first);

/* ---------- texts (section 7) ---------- */

export const DS_TEXTS = {
  noPapers: 'No papers dated',
  internalNoSheet: 'An internal assessment has no date sheet. Marks entry opens when the school decides.',
  draftBanner: (days: number | null) => `The date sheet is a draft. Parents cannot see it yet.${days === null ? '' : days > 0 ? ` Exams start in ${days} ${days === 1 ? 'day' : 'days'}.` : days === 0 ? ' Exams start today.' : ' Exams have started.'}`,
  sentLine: (when: string, by: string) => `Sent to parents and students on ${when} by ${by}`,
  sentCounts: (families: number, students: number) => `Date sheet sent to ${families} ${families === 1 ? 'family' : 'families'}${students > 0 ? ` and to ${students} ${students === 1 ? 'student' : 'students'} in the app` : ''}.`,
  notSharedYet: "The next exam's date sheet has not been shared yet.",
  noExam: 'No exam is scheduled for your class yet.',
  checksFailed: 'Fix the dates marked in red first.',
  notAllDated: 'Give every paper a date, a start time and an end time first.',
  noSyllabus: (n: number) => `${n} ${n === 1 ? 'paper has' : 'papers have'} no syllabus. Send anyway?`,
  shortNotice: (days: number, need: number) => `The first paper is ${days <= 0 ? 'today or past' : `in ${days} ${days === 1 ? 'day' : 'days'}`}; the school asks for ${need} ${need === 1 ? 'day' : 'days'} notice.`,
  shortNoticeBlocked: (need: number) => `The school's rule is ${need} days notice. Only the Principal can send with less.`,
  alreadySent: 'This date sheet is already sent. Changes go to the families as a change notice.',
  noDatesToSend: 'There is nothing to send: no paper has a date.',
  yearNotCurrent: 'A date sheet can be sent only in the Current year.',
  paperOver: 'This paper has already been held, so its date cannot change.',
  paperOnSentSheet: 'This paper is on a sent date sheet. Change the date sheet first.',
  hallNotSent: 'Hall tickets are made after the date sheet is sent.',
  ticketNotReady: 'Hall ticket is not ready. Please contact the class teacher.',
  ticketNone: 'The hall ticket is not ready yet.',
  noResults: 'No results published yet.',
  noReportCard: 'No report card published yet.',
  closedYear: (year: string) => `${year} is closed. This is the history of its exams.`,
  teacherOnly: 'Only the subject teacher of this paper or the exam cell can suggest a syllabus.',
  coveredSoFar: 'Covered so far',
  syllabus: 'Syllabus',
  roomDefault: 'Own classroom',
} as const;

const joinWords = (parts: readonly string[]): string => parts.join('; ');

export interface ChangeFact {
  subject: string;
  field: 'date' | 'start' | 'end' | 'reporting' | 'room' | 'syllabus' | 'added' | 'removed';
  old: string;
  new: string;
}

/** One phrase of a change ("Maths moved from 9 Dec to 11 Dec"). `old` and `new` of a date are ISO dates, of a time `HH:MM`, of a room the room text. */
export function changePhrase(c: ChangeFact): string {
  const dateText = (v: string): string => (v ? shortDate(v) : 'no date');
  switch (c.field) {
    case 'date':
      return c.old ? `${c.subject} moved from ${dateText(c.old)} to ${dateText(c.new)}` : `${c.subject} is on ${dateText(c.new)}`;
    case 'start':
      return `${c.subject} now starts at ${c.new}`;
    case 'end':
      return `${c.subject} now ends at ${c.new}`;
    case 'reporting':
      return `${c.subject} reporting time is now ${c.new}`;
    case 'room':
      return c.new ? `${c.subject} room is now ${c.new}` : `${c.subject} is in the own classroom`;
    case 'syllabus':
      return `${c.subject} syllabus changed`;
    case 'added':
      return `${c.subject} added on ${dateText(c.new)}`;
    case 'removed':
      return `${c.subject} removed (was ${dateText(c.old)})`;
  }
}

/** The message to the families of one class after a save (R22): one message listing every edit. */
export function changeMessage(classLabel: string, facts: readonly ChangeFact[]): string {
  const phrases = facts.map(changePhrase);
  return phrases.length === 1 ? `${classLabel} ${phrases[0]}. Please check Exams.` : `${classLabel}: ${joinWords(phrases)}. Please check Exams.`;
}

export const sentMessage = (exam: string, first: string): string => `${exam} starts on ${shortDate(first)}. The date sheet and syllabus are in Exams.`;
export const ticketReadyMessage = (exam: string): string => `Hall ticket for ${exam} is ready to download in Exams.`;
export const ticketChangedMessage = (exam: string): string => `The hall ticket for ${exam} was updated. Please download the new one.`;
export const postponeMessage = (classLabel: string, from: string, to: string): string => `${classLabel} papers of ${shortDate(from)} moved to ${shortDate(to)}. Please check Exams.`;
export const lateAlertText = (exam: string, days: number): string => `${exam} starts in ${days} ${days === 1 ? 'day' : 'days'}. The date sheet is not sent yet.`;

export interface ReminderPaper {
  subject: string;
  reporting: string | null;
  room: string;
}
/** "Tomorrow: Maths, report by 07:45, 7-A. Bring the hall ticket." With several papers they are listed with a semicolon. */
export function reminderMessage(papers: readonly ReminderPaper[]): string {
  const one = (p: ReminderPaper): string => [p.subject, p.reporting ? `report by ${p.reporting}` : '', p.room || DS_TEXTS.roomDefault.toLowerCase()].filter(Boolean).join(', ');
  return `Tomorrow: ${papers.map(one).join('; ')}. Bring the hall ticket.`;
}

/** The evening reminder of a paper day is due from the reminder time of the evening before until the day starts (R26). */
export function reminderWindow(date: string, reminderTime: string): { from: number; to: number } {
  return { from: Date.parse(`${calAddDays(date, -1)}T${isTime(reminderTime) ? reminderTime : '18:00'}:00+05:30`), to: dayStartAt(date) };
}

/* ---------- the syllabus text ---------- */

export const syllabusText = (s: { chapters: readonly { name: string }[]; text: string } | undefined | null): string => {
  if (!s) return '';
  const names = s.chapters.map((c) => c.name).join(', ');
  return [names, s.text.trim()].filter(Boolean).join('. ');
};

/* ---------- hall ticket details (R27) ---------- */

export interface TicketMissing {
  key: 'roll' | 'photo';
  text: string;
  /** A missing roll number blocks the ticket; a missing photo does not (R27). */
  blocks: boolean;
}
export function ticketMissing(i: { roll: number | null | undefined; hasPhoto: boolean; showPhoto: boolean }): TicketMissing[] {
  const out: TicketMissing[] = [];
  if (i.roll === null || i.roll === undefined) out.push({ key: 'roll', text: 'Roll number missing', blocks: true });
  if (i.showPhoto && !i.hasPhoto) out.push({ key: 'photo', text: 'Photo missing', blocks: false });
  return out;
}

/* ---------- CSV (section 6) ---------- */

const csvCell = (v: string | number): string => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csvOf = (header: readonly string[], rows: readonly (readonly (string | number)[])[]): string => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
export const DATESHEET_CSV_HEADER = ['Class', 'Subject', 'Date', 'Day', 'Start', 'End', 'Reporting', 'Room', 'Syllabus', 'Check'] as const;
export const CHANGES_CSV_HEADER = ['Class', 'Subject', 'Field', 'Old', 'New', 'By', 'At', 'Families told', 'Urgent', 'Version', 'Reason'] as const;
export const MISSING_CSV_HEADER = ['Class', 'Student', 'Admission number', 'Roll', 'Missing'] as const;
