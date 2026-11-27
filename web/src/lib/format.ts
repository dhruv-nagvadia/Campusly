/** Indian-context formatting helpers. English only for now (decision D2). */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "98250 41234" from a 10-digit mobile. */
export function formatMobile(mobile: string): string {
  const d = mobile.replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : mobile;
}

/** "+91 98xxx x1234": hides the middle digits. */
export function maskMobile(mobile: string): string {
  const d = mobile.replace(/\D/g, '').slice(-10);
  if (d.length !== 10) return mobile;
  return `+91 ${d.slice(0, 2)}xxx x${d.slice(6)}`;
}

/** "14 Aug 2026" */
export function formatDate(value: string | number | Date): string {
  const d = new Date(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "2:30 pm" */
export function formatTime(value: string | number | Date): string {
  const d = new Date(value);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/** "14 Aug 2026, 2:30 pm" */
export function formatDateTime(value: string | number | Date): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

/** "5 minutes ago" / "Today, 2:30 pm" style relative text for lists. */
export function formatRelative(value: string | number | Date, now: number = Date.now()): string {
  const diff = now - new Date(value).getTime();
  if (diff < 60_000) return 'Just now';
  const min = Math.round(diff / 60_000);
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  return formatDate(value);
}

/** "₹ 12,34,567" using the Indian digit grouping. */
export function formatINR(amount: number): string {
  return `₹ ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(amount)}`;
}

/** Fee amounts are stored in paise (Flow 11): "₹ 12,000" from 1200000. */
export function formatPaise(paise: number): string {
  return formatINR(paise / 100);
}

/** "AS" from "Aarav Sharma". Initials always come from the name. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** "m:ss" for countdowns. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Group a code for reading, e.g. an authenticator key: "ABCD EFGH". */
export function groupCode(code: string, size = 4): string {
  return code.match(new RegExp(`.{1,${size}}`, 'g'))?.join(' ') ?? code;
}

/** "2.4 MB" / "340 KB" for uploaded files. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
