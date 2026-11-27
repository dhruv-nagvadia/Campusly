/**
 * Flow 14a-3, screen a16: the form of a calendar entry as plain data, with the checks that spare a round trip (the server checks again and
 * its `fields` win), the request body, and the count of a series for the "This makes 8 entries." line.
 */
import type { CalendarEntryInputDto, CalendarEntryUpdateInputDto, CalendarItemDto, CalendarType } from '@/api/dto/calendar';
import { CALENDAR_TYPES, REMINDABLE_TYPES, REPEATABLE_TYPES } from '@/domain/calendar';

export type RepeatKind = 'none' | 'weekly' | 'monthly';

export interface EntryDraft {
  title: string;
  type: CalendarType;
  from: string;
  to: string;
  audience: 'all' | 'pick';
  classIds: string[];
  showToParents: boolean;
  note: string;
  circularId: string | null;
  remind: boolean;
  repeat: RepeatKind;
  until: string;
}

export const emptyDraft = (): EntryDraft => ({
  title: '',
  type: 'event',
  from: '',
  to: '',
  audience: 'all',
  classIds: [],
  showToParents: false,
  note: '',
  circularId: null,
  remind: false,
  repeat: 'none',
  until: '',
});

const asType = (t: string): CalendarType => CALENDAR_TYPES.find((c) => c === t) ?? 'event';

export const draftOf = (item: CalendarItemDto): EntryDraft => ({
  title: item.title,
  type: asType(item.type),
  from: item.from,
  to: item.to,
  audience: item.classIds.length > 0 ? 'pick' : 'all',
  classIds: item.classIds,
  showToParents: item.showToParents,
  note: item.note ?? '',
  circularId: item.circular?.id ?? null,
  remind: item.remind,
  repeat: 'none',
  until: '',
});

/** The class ids an entry applies to: none means all classes. */
export const classIdsOf = (d: EntryDraft): string[] => (d.audience === 'all' ? [] : d.classIds);

const sortedJoin = (ids: string[]): string => [...ids].sort().join(',');

export function sameDraft(a: EntryDraft, b: EntryDraft): boolean {
  return (
    a.title.trim() === b.title.trim() &&
    a.type === b.type &&
    a.from === b.from &&
    a.to === b.to &&
    sortedJoin(classIdsOf(a)) === sortedJoin(classIdsOf(b)) &&
    a.showToParents === b.showToParents &&
    a.note.trim() === b.note.trim() &&
    a.circularId === b.circularId &&
    a.remind === b.remind &&
    a.repeat === b.repeat &&
    a.until === b.until
  );
}

export const canRemind = (t: CalendarType): boolean => REMINDABLE_TYPES.includes(t);
export const canRepeat = (d: EntryDraft): boolean => REPEATABLE_TYPES.includes(d.type) && d.from !== '' && d.from === d.to;

export interface DraftContext {
  create: boolean;
  datesLocked: boolean;
  yearName: string;
  yearStart: string;
  yearEnd: string;
  titleMax: number;
  noteMax: number;
  maxRepeats: number;
}

const addDays = (iso: string, n: number): string => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
};

const addMonths = (iso: string, n: number): string => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
};

/** How many dates a series makes (the first included), counted up to one more than the limit. */
export function repeatCount(from: string, until: string, kind: RepeatKind, max: number): number {
  if (kind === 'none' || !from || !until || until < from) return 1;
  let n = 0;
  for (let k = 0; k <= max + 1; k++) {
    const date = kind === 'weekly' ? addDays(from, 7 * k) : addMonths(from, k);
    if (date > until) break;
    n++;
  }
  return n;
}

/** The problems found before the entry is sent, keyed by field (`until` is the repeat date). */
export function checkDraft(d: EntryDraft, c: DraftContext): Record<string, string> {
  const out: Record<string, string> = {};
  if (!c.datesLocked) {
    const title = d.title.trim();
    if (title === '') out.title = 'Required';
    else if (title.length > c.titleMax) out.title = `Use at most ${c.titleMax} characters.`;
    if (d.from === '') out.from = 'Pick a date';
    if (d.to === '') out.to = 'Pick a date';
    if (d.from && d.to && d.to < d.from) out.to = 'The end date cannot be before the start';
    if (!out.from && d.from && (d.from < c.yearStart || d.from > c.yearEnd)) out.from = `These dates are outside ${c.yearName}.`;
    if (!out.to && d.to && (d.to < c.yearStart || d.to > c.yearEnd)) out.to = `These dates are outside ${c.yearName}.`;
  }
  if (d.note.trim().length > c.noteMax) out.note = `Use at most ${c.noteMax} characters.`;
  if (d.audience === 'pick' && d.classIds.length === 0) out.classIds = 'Pick at least one class, or choose All classes.';
  if (c.create && d.repeat !== 'none') {
    if (!canRepeat(d)) out.until = 'Only a one-day Event or Activity can repeat.';
    else if (d.until === '') out.until = 'Pick the last date';
    else if (d.until <= d.from) out.until = 'The last date must be after the first date';
    else if (d.until > c.yearEnd) out.until = `These dates are outside ${c.yearName}.`;
    else if (repeatCount(d.from, d.until, d.repeat, c.maxRepeats) > c.maxRepeats) out.until = `A series can have at most ${c.maxRepeats} dates.`;
  }
  return out;
}

const common = (d: EntryDraft) => ({
  title: d.title.trim(),
  type: d.type,
  from: d.from,
  to: d.to,
  classIds: classIdsOf(d),
  note: d.note.trim(),
  circularId: d.circularId,
  remind: canRemind(d.type) ? d.remind : false,
});

export function createBody(d: EntryDraft, yearId: string, clientRequestId: string): CalendarEntryInputDto {
  return {
    yearId,
    ...common(d),
    showToParents: d.showToParents,
    ...(d.repeat !== 'none' && canRepeat(d) ? { repeat: { kind: d.repeat, until: d.until } } : {}),
    clientRequestId,
  };
}

/** `showToParents` is the value the server holds: the switch of an existing entry has its own call. */
export function updateBody(d: EntryDraft, shown: boolean, version: number, clientRequestId: string): CalendarEntryUpdateInputDto {
  return { ...common(d), showToParents: shown, version, clientRequestId };
}

/** "16:00" as "4:00 pm". */
export function clockText(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
