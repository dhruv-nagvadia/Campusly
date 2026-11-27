/**
 * Flow 14a-3, screen a17 and the parent Home card: words and small rules of the parent's school calendar (dates in words, type labels, the closed-day
 * words, which items are coming up). Pure functions; the pages only draw what these return.
 */
import type { CalendarDayDto, CalendarItemType, ParentCalendarItemDto } from '@/api/dto/calendar';
import { CALENDAR_TYPE_LABELS } from '@/domain/calendar';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface Ymd {
  y: number;
  m: number;
  d: number;
}

function parts(iso: string): Ymd | null {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? { y, m, d } : null;
}

/** "20 Oct" */
export function shortDay(iso: string): string {
  const p = parts(iso);
  return p ? `${p.d} ${MONTHS[p.m - 1]}` : iso;
}

/** "Tue 20 Oct" */
export function weekdayShortDay(iso: string): string {
  const p = parts(iso);
  return p ? `${WEEKDAYS[new Date(p.y, p.m - 1, p.d).getDay()]?.slice(0, 3)} ${shortDay(iso)}` : iso;
}

/** "Tuesday 20 October 2026" */
export function longDay(iso: string): string {
  const p = parts(iso);
  return p ? `${WEEKDAYS[new Date(p.y, p.m - 1, p.d).getDay()]} ${p.d} ${MONTH_NAMES[p.m - 1]} ${p.y}` : iso;
}

/** "October" from a month label ("October 2026") or a yyyy-mm month. */
export function monthName(labelOrMonth: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(labelOrMonth);
  if (m) return MONTH_NAMES[Number(m[2]) - 1] ?? labelOrMonth;
  return labelOrMonth.split(' ')[0] ?? labelOrMonth;
}

/** "20 Oct", "12 to 14 Oct", across months "30 Oct to 2 Nov". */
export function rangeText(from: string, to: string): string {
  if (from === to) return shortDay(from);
  const a = parts(from);
  const b = parts(to);
  if (!a || !b) return `${from} to ${to}`;
  if (a.y === b.y && a.m === b.m) return `${a.d} to ${shortDay(to)}`;
  return `${shortDay(from)} to ${shortDay(to)}`;
}

/** The words of an item's type: Holiday, Exam, PTM, Event, Activity, or "Answer by" for the closing date of a poll or consent form. */
export function itemTypeLabel(type: CalendarItemType): string {
  return type === 'deadline' ? 'Answer by' : CALENDAR_TYPE_LABELS[type];
}

export type ItemTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
export const ITEM_TYPE_TONES: Record<CalendarItemType, ItemTone> = {
  holiday: 'success',
  exam: 'warning',
  ptm: 'info',
  event: 'accent',
  activity: 'neutral',
  deadline: 'danger',
};

/** The type filter of the page, in the order of the chips. `all` is the empty choice. */
export const TYPE_FILTERS: { value: CalendarItemType | 'all'; label: string }[] = [
  { value: 'all', label: 'All types' },
  { value: 'holiday', label: 'Holidays' },
  { value: 'exam', label: 'Exams' },
  { value: 'ptm', label: 'Meetings' },
  { value: 'event', label: 'Events' },
  { value: 'activity', label: 'Activities' },
  { value: 'deadline', label: 'Answer by' },
];

export function isTypeFilter(value: string | null): value is CalendarItemType {
  return !!value && TYPE_FILTERS.some((f) => f.value === value && f.value !== 'all');
}

/** The title line of a card: a closing date reads "Answer by 25 Oct: Annual day participation"; everything else is the title. */
export function itemHeading(item: Pick<ParentCalendarItemDto, 'type' | 'title' | 'from'>): string {
  return item.type === 'deadline' ? `Answer by ${shortDay(item.from)}: ${item.title}` : item.title;
}

/** The word under a day number, short for a phone. Empty for a normal day. */
export function closedShort(kind: CalendarDayDto['kind']): string {
  if (kind === 'weekly_off') return 'Off';
  if (kind === 'holiday') return 'Holiday';
  if (kind === 'no_teaching') return 'No classes';
  if (kind === 'half_day') return 'Half day';
  return '';
}

/**
 * The closed-day kind in words: "Weekly off", "Holiday: Dussehra" (a name only when the school showed it), "School closed", "No classes". Empty for a
 * normal day or a day outside the school year.
 */
export function closedWords(day: Pick<CalendarDayDto, 'kind' | 'label'>): string {
  const label = day.label?.trim() ?? '';
  if (day.kind === 'weekly_off') return label || 'Weekly off';
  if (day.kind === 'holiday') return label && label !== 'School closed' ? `Holiday: ${label}` : 'School closed';
  if (day.kind === 'no_teaching') return !label || label === 'No teaching' ? 'No classes' : label;
  if (day.kind === 'half_day') return label || 'Half day';
  return '';
}

/** True for a day the school is closed (not a half day). */
export function isClosed(kind: CalendarDayDto['kind']): boolean {
  return kind === 'weekly_off' || kind === 'holiday' || kind === 'no_teaching';
}

export function itemCountText(n: number): string {
  return n === 0 ? 'no items' : n === 1 ? '1 item' : `${n} items`;
}

/** The name the screen reader hears for one day cell: "Tuesday 20 October 2026, Dussehra, school closed, 1 item". */
export function dayCellName(date: string, day: Pick<CalendarDayDto, 'kind' | 'label'>, count: number, today: boolean): string {
  const words = closedWords(day);
  return [longDay(date), today ? 'today' : '', words, itemCountText(count)].filter(Boolean).join(', ');
}

/** Items in date order, then by title. */
export function sortItems<T extends Pick<ParentCalendarItemDto, 'from' | 'to' | 'title'>>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.title.localeCompare(b.title));
}

/** Items still ahead of the family: not cancelled and not over by `today`. In date order. */
export function upcomingItems<T extends Pick<ParentCalendarItemDto, 'from' | 'to' | 'title' | 'status'>>(items: readonly T[], today: string): T[] {
  return sortItems(items.filter((i) => i.status !== 'cancelled' && i.to >= today));
}

/** "Today", "Tomorrow" or "" for the line before a date on the Home card. */
export function relativeDay(from: string, today: string): string {
  if (from <= today) return 'Today';
  const a = parts(today);
  const b = parts(from);
  if (!a || !b) return '';
  const days = Math.round((new Date(b.y, b.m - 1, b.d).getTime() - new Date(a.y, a.m - 1, a.d).getTime()) / 86_400_000);
  return days === 1 ? 'Tomorrow' : '';
}

/** The month that holds `date`: `yyyy-mm`. */
export const monthOf = (date: string): string => date.slice(0, 7);
