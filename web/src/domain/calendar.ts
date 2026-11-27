/**
 * Flow 14a-3: the school calendar that is published to parents. Constants, labels and the pure rules (dates, checks, series, grouping of
 * Flow 6 rows, message texts, CSV). Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (3.7, 3.9, 4 R39 to R42, section 22).
 */

/** What an entry is. A Holiday typed here is display only: it never makes the day a holiday for attendance, the timetable or fees (Flow 6 does). */
export const CALENDAR_TYPES = ['holiday', 'exam', 'ptm', 'event', 'activity'] as const;
export type CalendarType = (typeof CALENDAR_TYPES)[number];
/** The types a filter may name: an entry type, or a poll or consent form closing date. */
export const CALENDAR_ITEM_TYPES_LIST: readonly string[] = [...CALENDAR_TYPES, 'deadline'];
export const CALENDAR_TYPE_LABELS: Record<CalendarType, string> = { holiday: 'Holiday', exam: 'Exam', ptm: 'PTM', event: 'Event', activity: 'Activity' };

/** Types that may repeat (an assembly every Monday, a club every Thursday). Holiday, Exam and PTM are always typed one by one. */
export const REPEATABLE_TYPES: readonly CalendarType[] = ['event', 'activity'];
/** Types for which "Remind parents the day before" is offered. */
export const REMINDABLE_TYPES: readonly CalendarType[] = ['exam', 'ptm', 'event', 'activity'];

/** Where an item on the calendar comes from. `deadline`, `exam` and `ptm` are never typed here. */
export const CALENDAR_SOURCES = ['own', 'holiday', 'event', 'deadline', 'exam', 'ptm'] as const;
export type CalendarSource = (typeof CALENDAR_SOURCES)[number];
export const CALENDAR_SOURCE_LABELS: Record<CalendarSource, string> = {
  own: 'Added here',
  holiday: 'Flow 6 holiday list',
  event: 'Flow 6 events',
  deadline: 'Poll or consent form closing',
  exam: 'Exam date sheet',
  ptm: 'Parent-teacher meeting',
};

/** What a day of the grid is, from the Flow 6 calendar (`dayKindOf`, holidays and "No teaching" events). */
export type CalendarDayKind = 'working' | 'half_day' | 'weekly_off' | 'holiday' | 'no_teaching' | 'outside_year';

/** What happened to an entry that parents are told about, or that was left in the history. */
export type CalendarChangeKind = 'moved' | 'cancelled' | 'removed' | 'reminder';

export const ENTRY_TITLE_MAX = 120;
export const ENTRY_NOTE_MAX = 300;
/** Cancel reason, as for withdrawing a circular (REASON_MIN and REASON_MAX of ./communication). */
export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 300;
/** A series makes at most this many entries (one year of weekly dates). */
export const MAX_REPEATS = 52;
/** Entries of one school and year (Flow 6 copies included): a limit so a demo database stays small. */
export const MAX_ENTRIES_PER_YEAR = 500;
/** Flow 6 rows sent in one "Show to parents" call. */
export const MAX_PUBLISH_ROWS = 200;
/** A moved or cancelled entry carries its "Date changed" or "Cancelled" tag in the parent calendar for this many days. */
export const CHANGE_TAG_DAYS = 14;
/** "Remind parents the day before" goes out at this time (release rule R30: the first read after it). */
export const REMINDER_TIME = '16:00';
/** Link choices answered at most. */
export const MAX_LINK_CHOICES = 20;

/* ---------- pure rules (Flow 14a-3 backend) ---------- */

export const CAL_MSG = {
  title: 'Required',
  titleMax: `Use at most ${ENTRY_TITLE_MAX} characters.`,
  type: 'Choose a type',
  noteMax: `Use at most ${ENTRY_NOTE_MAX} characters.`,
  date: 'Pick a date',
  toBeforeFrom: 'The end date cannot be before the start',
  classes: 'Choose classes of this school year.',
  remind: 'Reminders are offered for Exam, PTM, Event and Activity.',
  reasonShort: `Give a reason of at least ${CANCEL_REASON_MIN} characters.`,
  reasonLong: `Use at most ${CANCEL_REASON_MAX} characters.`,
  parentsCurrentOnly: 'Parents see the calendar of the current year only.',
  sourceLockedHoliday: 'Dates come from the Flow 6 holiday list. Change them under Academic years.',
  sourceLockedEvent: 'Dates come from the Flow 6 events. Change them under Academic years.',
  sourceLockedExam: 'Dates come from the exam date sheet.',
  sourceLockedPtm: 'Dates come from the parent-teacher meeting plan.',
  deadlineLocked: 'The closing date is set on the circular.',
  datePassed: 'The new date has passed.',
  over: 'This entry is over. Its dates cannot be changed.',
  cancelled: 'This entry was cancelled. It cannot be changed.',
  alreadyCancelled: 'This entry is already cancelled.',
  published: 'This entry was shown to parents. Cancel it instead so they are told.',
  flow6NoDelete: 'A Flow 6 date cannot be deleted here. Hide or cancel it.',
  linkTaken: 'This circular is already linked to another entry.',
  entryLinkTaken: 'This entry is already linked to another circular.',
  changed: 'Someone changed this entry. The latest version is shown.',
  readOnlyTrustee: 'Trustees read the calendar.',
  readOnlyRole: 'Only the Principal, Vice Principal and Administrative Officer change the calendar.',
  noPage: 'You cannot see this page.',
  pickDate: 'Pick at least one date.',
  tooManyRows: `Pick at most ${MAX_PUBLISH_ROWS} dates at a time.`,
  alreadyPublished: 'Every date you picked is already shown to parents.',
  series: `A series can have at most ${MAX_REPEATS} dates.`,
  seriesOnly: 'Only a one-day Event or Activity can repeat.',
  seriesLink: 'Link a circular to one date, not to a series.',
  noChild: 'No child is linked to this mobile number. Ask the school office.',
  hideNote: 'Hiding does not tell parents. To tell them it is off, cancel it instead.',
} as const;

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isCalendarDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

const dayNum = (iso: string): number => Number(iso.slice(8, 10));
const monthNum = (iso: string): number => Number(iso.slice(5, 7));
export const calAddDays = (iso: string, n: number): string => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const calDaysBetween = (a: string, b: string): number => Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000);

/** "12 Oct". */
export const shortDate = (iso: string): string => `${dayNum(iso)} ${SHORT_MONTHS[monthNum(iso) - 1] ?? ''}`;

/** "12 Oct", "12 to 14 Oct", "30 Oct to 2 Nov" (across years the year is added). */
export function dateRangeText(from: string, to: string): string {
  if (from === to) return shortDate(from);
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${shortDate(from)} ${from.slice(0, 4)} to ${shortDate(to)} ${to.slice(0, 4)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${dayNum(from)} to ${shortDate(to)}`;
  return `${shortDate(from)} to ${shortDate(to)}`;
}

/* months (`yyyy-mm`) */
export const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const monthLabel = (m: string): string => `${LONG_MONTHS[Number(m.slice(5, 7)) - 1] ?? ''} ${m.slice(0, 4)}`;
export const monthName = (m: string): string => LONG_MONTHS[Number(m.slice(5, 7)) - 1] ?? '';
export function addMonths(m: string, n: number): string {
  const idx = Number(m.slice(0, 4)) * 12 + (Number(m.slice(5, 7)) - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}
export const daysInMonth = (m: string): number => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
export const monthFirst = (m: string): string => `${m}-01`;
export const monthLast = (m: string): string => `${m}-${String(daysInMonth(m)).padStart(2, '0')}`;
export const monthDates = (m: string): string[] => Array.from({ length: daysInMonth(m) }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`);
/** 0 = Sunday. */
export const firstWeekdayOf = (m: string): number => new Date(`${monthFirst(m)}T00:00:00Z`).getUTCDay();

/** Text and shape checks of an entry (title, type, dates, note, classes, switches). Checks against the year come after, on the server. */
export function checkEntryFields(i: { title?: unknown; type?: unknown; from?: unknown; to?: unknown; note?: unknown; classIds?: unknown; showToParents?: unknown; remind?: unknown }): Record<string, string> {
  const out: Record<string, string> = {};
  const title = typeof i.title === 'string' ? i.title.trim() : '';
  if (!title) out.title = CAL_MSG.title;
  else if (title.length > ENTRY_TITLE_MAX) out.title = CAL_MSG.titleMax;
  const typeOk = typeof i.type === 'string' && (CALENDAR_TYPES as readonly string[]).includes(i.type);
  if (!typeOk) out.type = CAL_MSG.type;
  if (!isCalendarDate(i.from)) out.from = CAL_MSG.date;
  if (!isCalendarDate(i.to)) out.to = CAL_MSG.date;
  if (isCalendarDate(i.from) && isCalendarDate(i.to) && i.to < i.from) out.to = CAL_MSG.toBeforeFrom;
  if (i.note !== undefined && i.note !== null && typeof i.note !== 'string') out.note = CAL_MSG.noteMax;
  else if (typeof i.note === 'string' && i.note.trim().length > ENTRY_NOTE_MAX) out.note = CAL_MSG.noteMax;
  if (!Array.isArray(i.classIds) || i.classIds.some((c) => typeof c !== 'string')) out.classIds = CAL_MSG.classes;
  if (typeof i.showToParents !== 'boolean') out.showToParents = 'Choose whether parents see it.';
  if (i.remind !== undefined && typeof i.remind !== 'boolean') out.remind = CAL_MSG.remind;
  else if (i.remind === true && typeOk && !(REMINDABLE_TYPES as readonly string[]).includes(i.type as string)) out.remind = CAL_MSG.remind;
  return out;
}

/** A cancel reason: 5 to 300 characters. */
export function checkCancelReason(reason: unknown): string | null {
  const r = typeof reason === 'string' ? reason.trim() : '';
  if (r.length < CANCEL_REASON_MIN) return CAL_MSG.reasonShort;
  if (r.length > CANCEL_REASON_MAX) return CAL_MSG.reasonLong;
  return null;
}

/** Dates of a series, the first included, stopping after `MAX_REPEATS + 1` so the caller can see it is too long. Monthly: the same day, or the last day of a shorter month. */
export function seriesDates(from: string, kind: 'weekly' | 'monthly', until: string): string[] {
  const out: string[] = [];
  const start = from.slice(0, 7);
  const day = dayNum(from);
  for (let i = 0; i <= MAX_REPEATS; i++) {
    let d: string;
    if (kind === 'weekly') d = calAddDays(from, i * 7);
    else {
      const m = addMonths(start, i);
      d = `${m}-${String(Math.min(day, daysInMonth(m))).padStart(2, '0')}`;
    }
    if (d > until) break;
    out.push(d);
  }
  return out;
}

export interface SourceRowFacts {
  id: string;
  date: string;
  name: string;
  /** Gujarat list kind; '' for an event. */
  kind: string;
}

/**
 * Groups Flow 6 holiday rows (one row per working day) into the items parents see: rows of the same name and kind whose dates have only days
 * that are not working days between them (weekly offs) are one group. Input order does not matter.
 */
export function groupSourceRows(rows: readonly SourceRowFacts[], isWorking: (date: string) => boolean): SourceRowFacts[][] {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const groups: SourceRowFacts[][] = [];
  for (const r of sorted) {
    const g = groups[groups.length - 1];
    const prev = g?.[g.length - 1];
    let join = !!g && !!prev && prev.name === r.name && prev.kind === r.kind && r.date > prev.date;
    if (join && prev) {
      for (let d = calAddDays(prev.date, 1); d < r.date; d = calAddDays(d, 1)) {
        if (isWorking(d)) {
          join = false;
          break;
        }
      }
    }
    if (join && g) g.push(r);
    else groups.push([r]);
  }
  return groups;
}

/** The moment the day-before reminder goes out: 16:00 school time on the day before `from`. */
export const reminderAt = (from: string): number => Date.parse(`${calAddDays(from, -1)}T${REMINDER_TIME}:00+05:30`);
/** The first moment of a date, school time. */
export const dayStartAt = (date: string): number => Date.parse(`${date}T00:00:00+05:30`);

/** Parents can see it now: active, switched on and the year is the Current one (CR4). */
export const isShownToParents = (e: { status: string; showToParents: boolean }, yearStatus: string): boolean => e.status === 'active' && e.showToParents && yearStatus === 'current';
/** A "Date changed" or "Cancelled" tag is kept for 14 days. */
export const tagIsLive = (at: number, now: number): boolean => now - at < CHANGE_TAG_DAYS * 86_400_000;

/** The texts that go out and that are kept as tags (section 22.7). Nothing here names a child or gives the reason in a message (CD18). */
export const CAL_TEXTS = {
  moved: (title: string, oldRange: string, newRange: string): string => `Change of date: ${title} moves from ${oldRange} to ${newRange}. Open the app to see the calendar.`,
  cancelled: (title: string, range: string): string => `Cancelled: ${title} on ${range}. Open the app to see the calendar.`,
  cancelledSeries: (title: string, first: string, n: number): string => `Cancelled: ${title} from ${first} (${n} dates). Open the app to see the calendar.`,
  holidayRemoved: (title: string, date: string): string => `Update: ${title} on ${date} is no longer a holiday. School is open.`,
  eventRemoved: (title: string, date: string): string => `Cancelled: ${title} on ${date}.`,
  reminder: (title: string, range: string): string => `Reminder: ${title} is tomorrow, ${range}. Open the app to see the calendar.`,
  sms: (school: string): string => `${school}: the school calendar has changed. Open the app to see it.`,
  smsReminder: (school: string): string => `${school}: reminder about a school date tomorrow. Open the app to see the calendar.`,
  movedTag: (oldFrom: string, oldTo: string, newFrom: string, newTo: string): string => `Moved from ${dateRangeText(oldFrom, oldTo)} to ${dateRangeText(newFrom, newTo)}.`,
  cancelTag: (reason: string): string => `Cancelled: ${reason.trim().replace(/\.$/, '')}.`,
  holidayRemovedTag: 'No longer a holiday. School is open.',
  eventRemovedTag: 'Cancelled: removed from the school events.',
  removedHolidayReason: 'Removed from the school holiday list.',
  removedEventReason: 'Removed from the school events.',
};

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Saved. 412 families in 3 classes were told about the new date." */
export function toldMessage(kind: CalendarChangeKind, families: number, classes: number): string {
  const who = `${plural(families, 'family', 'families')} in ${plural(classes, 'class', 'classes')} ${families === 1 ? 'was' : 'were'} told`;
  if (kind === 'moved') return `Saved. ${who} about the new date.`;
  if (kind === 'cancelled') return `Cancelled. ${who}.`;
  return `${who}.`;
}

export const CSV_HEADER = ['From', 'To', 'Type', 'Title', 'Applies to', 'Shown to parents', 'Source', 'Status', 'Circular', 'Note'] as const;
const csvCell = (v: string): string => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
/** The CSV text (header and rows); the page adds the byte order mark. */
export const calendarCsv = (rows: readonly (readonly string[])[]): string => [CSV_HEADER as readonly string[], ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
