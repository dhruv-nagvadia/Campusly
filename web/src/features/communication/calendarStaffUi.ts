/**
 * Flow 14a-3, staff screens a15, a15b, a16: small pure helpers (dates in words, item targets, the month as weeks, type icons).
 * Nothing here decides a rule: the server sends the flags, the reasons and the counts.
 */
import { Clock, FileText, PartyPopper, Sun, Trophy, Users, type LucideIcon } from 'lucide-react';
import type { CalendarDayDto, CalendarItemDto, CalendarItemType, CalendarDayKind, SchoolCalendarDto } from '@/api/dto/calendar';
import { CALENDAR_TYPE_LABELS, CALENDAR_TYPES } from '@/domain/calendar';

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** The CSV is saved with the byte order mark, as for the other exports. */
export const CSV_BOM = String.fromCharCode(0xfeff);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const WEEKDAY_SHORT = DAYS;
export const WEEKDAY_LONG = DAYS_LONG;

const parts = (iso: string): { y: number; m: number; d: number; wd: number } => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return { y, m, d, wd: new Date(y, m - 1, d).getDay() };
};

/** "20 Oct" */
export const shortDate = (iso: string): string => {
  const p = parts(iso);
  return `${p.d} ${MONTHS[p.m - 1] ?? ''}`;
};

/** "20 Oct 2026" */
export const fullDate = (iso: string): string => `${shortDate(iso)} ${parts(iso).y}`;

/** "Tue 20 Oct 2026" */
export const dateHeading = (iso: string): string => `${DAYS[parts(iso).wd] ?? ''} ${fullDate(iso)}`;

/** "Tuesday 20 October 2026" (the accessible name of a cell). */
export const longDate = (iso: string): string => {
  const p = parts(iso);
  return `${DAYS_LONG[p.wd] ?? ''} ${p.d} ${MONTHS_LONG[p.m - 1] ?? ''} ${p.y}`;
};

/** "20 Oct", "12 to 14 Oct", "30 Oct to 2 Nov" (the same way the server writes dates in messages). */
export const rangeText = (from: string, to: string): string => {
  if (from === to) return shortDate(from);
  const a = parts(from);
  const b = parts(to);
  if (a.y === b.y && a.m === b.m) return `${a.d} to ${shortDate(to)}`;
  return `${shortDate(from)} to ${shortDate(to)}`;
};

/** "October" from "2026-10". */
export const monthName = (month: string): string => MONTHS_LONG[Number(month.slice(5, 7)) - 1] ?? '';

export const ITEM_TYPE_LABELS: Record<CalendarItemType, string> = { ...CALENDAR_TYPE_LABELS, deadline: 'Closing date' };
export const ITEM_TYPES: readonly CalendarItemType[] = [...CALENDAR_TYPES, 'deadline'];
export const isItemType = (v: string | null): v is CalendarItemType => ITEM_TYPES.some((t) => t === v);

export const TYPE_ICON: Record<CalendarItemType, LucideIcon> = { holiday: Sun, exam: FileText, ptm: Users, event: PartyPopper, activity: Trophy, deadline: Clock };

/** What a day is, in words, when it is not a working day. The grid never uses colour alone. */
export const DAY_KIND_WORD: Record<CalendarDayKind, string> = {
  working: '',
  half_day: 'Half day',
  weekly_off: 'Weekly off',
  holiday: 'Holiday',
  no_teaching: 'No teaching',
  outside_year: 'Outside the year',
};

/** The legend of the day kinds (a list, so the meaning is in words). */
export const LEGEND_KINDS: CalendarDayKind[] = ['weekly_off', 'holiday', 'no_teaching', 'half_day'];

/** What opening an item does: the entry drawer, the Flow 6 dates drawer at its row, or the results page of a poll or consent form. */
export type ItemTarget = { kind: 'entry'; id: string } | { kind: 'row'; key: string } | { kind: 'link'; href: string } | { kind: 'none' };

export function itemTarget(item: CalendarItemDto): ItemTarget {
  if (item.entryId) return { kind: 'entry', id: item.entryId };
  if (item.source === 'deadline') return item.href ? { kind: 'link', href: item.href } : { kind: 'none' };
  if (item.source === 'holiday' || item.source === 'event') return { kind: 'row', key: item.key };
  return { kind: 'none' };
}

/** "Dussehra, holiday, Flow 6 list, not shown to parents" for a chip or a button. */
export function itemName(item: CalendarItemDto): string {
  const bits = [item.title, ITEM_TYPE_LABELS[item.type].toLowerCase()];
  if (item.status === 'cancelled') bits.push('cancelled');
  if (item.source !== 'deadline') bits.push(item.shown ? 'shown to parents' : 'not shown to parents');
  return bits.join(', ');
}

/** The month as rows of seven (Sunday first); a missing day is null. */
export function monthWeeks(days: CalendarDayDto[], firstWeekday: number): (CalendarDayDto | null)[][] {
  const cells: (CalendarDayDto | null)[] = [...Array.from({ length: firstWeekday }, () => null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (CalendarDayDto | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** The items of the month answer by key, and by the first date they touch (for the list). */
export function itemIndex(data: SchoolCalendarDto): Map<string, CalendarItemDto> {
  return new Map(data.items.map((i) => [i.key, i]));
}

/** Items grouped by their first date inside the month shown, in date order (an item that began earlier is listed on the first of the month). */
export function groupByDate(items: CalendarItemDto[], month: string): { date: string; items: CalendarItemDto[] }[] {
  const first = `${month}-01`;
  const map = new Map<string, CalendarItemDto[]>();
  for (const i of items) {
    const date = i.from < first ? first : i.from;
    map.set(date, [...(map.get(date) ?? []), i]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, items: list }));
}

/** A date input value, or '' when it is not a date. */
export const asDate = (v: string | null): string => (v && DATE_RE.test(v) ? v : '');
