/**
 * Dates from the API are local date-times without a zone ("2026-12-10T00:00:00"), which JavaScript reads as local time.
 * Never pass a date-only string ("2026-12-10"): it is read as UTC and can shift a day.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 86_400_000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Whole days from today: 0 today, 1 tomorrow, -1 yesterday. */
export const daysFromToday = (iso: string, now: Date = new Date()): number =>
  Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY_MS);

/** "8 Jun 2026" */
export const formatDate = (iso: string): string => {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

/** "21 Nov" */
export const formatShortDate = (iso: string): string => {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
};

/** "Mon, 24 Nov" */
export const formatWeekday = (iso: string): string => `${DAYS[new Date(iso).getDay()]}, ${formatShortDate(iso)}`;

/** "9:15 am" */
export const formatTime = (iso: string): string => {
  const date = new Date(iso);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
};

/** "Today · Mon, 24 Nov", "Yesterday · Sun, 23 Nov", "Fri, 21 Nov" */
export const formatDayHeading = (iso: string): string => {
  const diff = daysFromToday(iso);
  if (diff === 0) return `Today · ${formatWeekday(iso)}`;
  if (diff === -1) return `Yesterday · ${formatWeekday(iso)}`;
  return formatWeekday(iso);
};

/** "Today", "Yesterday", or "21 Nov": for list rows. */
export const formatRelativeDay = (iso: string): string => {
  const diff = daysFromToday(iso);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  return formatShortDate(iso);
};

/** "DEC" */
export const formatMonthTag = (iso: string): string => MONTHS[new Date(iso).getMonth()].toUpperCase();

/** "06" */
export const formatDayOfMonth = (iso: string): string => String(new Date(iso).getDate()).padStart(2, '0');

/** Day key for grouping: "2026-11-24" */
export const dayKey = (iso: string): string => iso.slice(0, 10);

/** "Today", "Tomorrow", "In 10 days", or "" when past. */
export const formatCountdown = (iso: string, now: Date = new Date()): string => {
  const diff = daysFromToday(iso, now);
  if (diff < 0) return '';
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `In ${diff} days`;
};

/** "Sat, 5 Dec · 10:00 am" */
export const formatDayTime = (iso: string): string => `${formatWeekday(iso)} · ${formatTime(iso)}`;

/** "Friday, 28 November" */
export const formatLongDay = (iso: string): string => {
  const date = new Date(iso);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]}`;
};

/** "Just now", "25 min ago", "2h ago" today; otherwise "Yesterday" or "21 Nov". */
export const formatAgo = (iso: string, now: Date = new Date()): string => {
  if (daysFromToday(iso, now) !== 0) return formatRelativeDay(iso);
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)}h ago`;
};
