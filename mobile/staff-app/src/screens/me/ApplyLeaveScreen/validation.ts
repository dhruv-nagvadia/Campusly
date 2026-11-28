import type { ApplyLeaveErrors } from './types';

export const REASON_MIN = 10;

export const validateLeave = (from: string, to: string, reason: string): ApplyLeaveErrors => ({
  dates: to < from ? 'The last day is before the first day.' : null,
  reason: reason.trim().length < REASON_MIN ? `Write at least ${REASON_MIN} characters.` : null,
});
