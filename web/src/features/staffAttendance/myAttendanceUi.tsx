import { Badge, type BadgeTone } from '@/components/ui';
import type { MyAttendanceDto, MyDayDto, RegStatusDto } from '@/api/dto/staffAttendance';
import { MONTH_LOCKED_TEXT, regProblem, type DayStatus } from '@/domain/staffAttendance';

/** Shared bits of My attendance (D1), the missed punch (D2) and the Home card (D3): status chips, time text and the "why not" lines. */

const DAY_TONE: Record<DayStatus, BadgeTone> = {
  Present: 'success',
  Late: 'warning',
  'Half day': 'warning',
  'Not punched': 'danger',
  Absent: 'danger',
  'On leave': 'info',
  'Leave pending': 'info',
  'On duty': 'info',
  'Not yet': 'neutral',
  'No shift': 'neutral',
};
export const dayTone = (s: DayStatus | null): BadgeTone => (s ? DAY_TONE[s] : 'neutral');

/** The status word of a day (never colour alone). */
export function DayStatusChip({ status, text }: { status: DayStatus | null; text: string }) {
  if (!status && !text) return null;
  return <Badge tone={dayTone(status)}>{text || status}</Badge>;
}

const REG_TONE: Record<RegStatusDto, BadgeTone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Withdrawn: 'neutral' };
export function RegStatusChip({ status }: { status: RegStatusDto }) {
  return <Badge tone={REG_TONE[status]}>{status}</Badge>;
}

export const NONE = '–';
export const timeText = (t: string | null): string => t ?? NONE;

/** 6.38 hours as "6 h 23 min". */
export function hoursText(hours: number): string {
  if (hours <= 0) return NONE;
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Whole days or a half: "2", "0.5". */
export const countText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Why a day cannot get a missed punch, or null when it can. The server decides (`canRegularise`); this only words the reason
 * from the same rule (`regProblem`) so the disabled button can say it.
 */
export function missedPunchReason(day: MyDayDto, my: Pick<MyAttendanceDto, 'regs' | 'locked' | 'month'>, today: string): string | null {
  if (day.canRegularise) return null;
  if (day.regularisation === 'Pending') return 'A request for this day is waiting for a decision.';
  if (day.kind === 'off' || day.kind === 'holiday') return 'This day is a holiday or a weekly off.';
  if (day.kind === 'future') return 'This day has not come yet.';
  if (day.kind === 'before') return 'Attendance is not kept for this day.';
  const missing = day.status === 'Not punched' || day.status === 'Absent' || day.flags.includes('Out missing');
  if (!missing) return 'Nothing is missing on this day.';
  if (my.locked) return MONTH_LOCKED_TEXT(my.month);
  const p = regProblem({ date: day.date, today, windowDays: my.regs.windowDays, usedThisMonth: my.regs.used, limit: my.regs.limit, locked: false, inTime: '09:00', outTime: null, working: true });
  return p?.message ?? 'A missed punch cannot be sent for this day.';
}
