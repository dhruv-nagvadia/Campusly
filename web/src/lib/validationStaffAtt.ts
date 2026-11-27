import { z } from 'zod';
import {
  LATE_RULE_EFFECTS,
  MANUAL_REASON_MAX,
  MANUAL_REASON_MIN,
  PHONE_LOCATIONS,
  REG_REASON_MAX,
  REG_REASON_MIN,
  REOPEN_REASON_MAX,
  REOPEN_REASON_MIN,
  TIME_RE,
  WAIVER_REASON_MAX,
  WAIVER_REASON_MIN,
} from '@/domain/staffAttendance';
import { REQUIRED } from './validationStudents';

/**
 * Flow 13d rules for the mock server and the forms: punch, missed punch, marks, waiver, shifts, settings, devices, import, month actions.
 * Brief: docs/flows/13-attendance-leave-proxy/d1 to d8. Messages are the exact copy of the screen docs.
 */

const DATE_TEXT = 'Pick a date';
const date = z.string({ error: DATE_TEXT }).regex(/^\d{4}-\d{2}-\d{2}$/, DATE_TEXT);
const time = z.string({ error: 'Use a time like 09:30' }).regex(TIME_RE, 'Use a time like 09:30');
const optTime = z
  .string()
  .regex(TIME_RE, 'Use a time like 09:30')
  .optional()
  .or(z.literal('').transform(() => undefined));
const text = (min: number, max: number, message: string) =>
  z
    .string({ error: message })
    .trim()
    .min(min, message)
    .max(max, `Use ${max} characters or fewer`);

const phone = z.object({
  location: z.enum(PHONE_LOCATIONS),
  distanceM: z.number().int().nonnegative().optional(),
});

export const punchSchema = z.object({
  action: z.enum(['in', 'out']),
  phone,
  phoneTime: z.number(),
  confirm: z.boolean().optional(),
});

export const offlinePunchSchema = z.object({
  punches: z
    .array(z.object({ at: z.number(), skewMin: z.number(), direction: z.enum(['in', 'out']), phone }))
    .min(1)
    .max(50),
});

export const regularisationSchema = z.object({
  date,
  inTime: optTime,
  outTime: optTime,
  reason: text(REG_REASON_MIN, REG_REASON_MAX, `Write at least ${REG_REASON_MIN} characters`),
});

export const markAbsentSchema = z.object({
  staffId: z.string().min(1, REQUIRED),
  date,
  reason: text(MANUAL_REASON_MIN, MANUAL_REASON_MAX, `Write at least ${MANUAL_REASON_MIN} characters`),
});
export const undoAbsentSchema = z.object({
  staffId: z.string().min(1, REQUIRED),
  date,
  reason: z.string().trim().max(MANUAL_REASON_MAX).optional(),
});
export const manualPunchSchema = z.object({
  staffId: z.string().min(1, REQUIRED),
  date,
  time,
  direction: z.enum(['in', 'out']),
  reason: text(MANUAL_REASON_MIN, MANUAL_REASON_MAX, `Write at least ${MANUAL_REASON_MIN} characters`),
});
export const punchReviewSchema = z.object({
  decision: z.enum(['accept', 'reject']),
  note: z.string().trim().max(MANUAL_REASON_MAX).optional(),
});

export const waiverCheckSchema = z.object({
  staffId: z.string().nullable(),
  from: date,
  to: date,
});
export const waiverSchema = waiverCheckSchema.extend({
  reason: text(WAIVER_REASON_MIN, WAIVER_REASON_MAX, `Write at least ${WAIVER_REASON_MIN} characters`),
});

export const shiftSchema = z.object({
  name: z.string({ error: REQUIRED }).trim().min(1, REQUIRED).max(60),
  category: z.enum(['Teaching', 'Non-teaching']).nullable(),
  staffIds: z.array(z.string()).max(200),
  reportTime: time,
  endTime: time,
  graceMin: z.number({ error: 'Enter whole minutes' }),
  cutoffTime: time,
  halfIfFirstAfter: time,
  halfIfLastBefore: time,
  lateCount: z.number({ error: 'Enter a whole number' }),
  lateEffect: z.enum(LATE_RULE_EFFECTS),
  effectiveFrom: date,
});

export const settingsSchema = z.object({
  lat: z.number({ error: 'Enter the latitude' }),
  lng: z.number({ error: 'Enter the longitude' }),
  radiusM: z.number({ error: 'Enter whole metres' }),
  appPunchTeaching: z.boolean(),
  appPunchNonTeaching: z.boolean(),
  punchOutRequired: z.boolean(),
  regLimit: z.number({ error: 'Enter a whole number' }),
  regWindowDays: z.number({ error: 'Enter whole days' }),
  summaryTime: time,
  closeCutoffDay: z.number({ error: 'Enter a whole number' }),
});

export const deviceSchema = z.object({
  name: text(3, 40, 'Use 3 to 40 characters'),
  brand: z.string({ error: REQUIRED }).trim().min(1, REQUIRED).max(30),
  model: z.string().trim().max(40).default(''),
  serial: z.string({ error: REQUIRED }).trim().min(3, 'Use at least 3 characters').max(40),
  location: z.string().trim().max(80).default(''),
  status: z.enum(['Active', 'Off']).optional(),
});
export const mapDeviceUserSchema = z.object({
  deviceUserId: z.string({ error: REQUIRED }).trim().min(1, REQUIRED).max(20, 'Use 20 characters or fewer'),
  staffId: z.string().min(1, REQUIRED),
});
export const importSchema = z.object({
  csv: z.string({ error: 'Choose a file' }).min(1, 'Choose a file'),
  fileName: z.string().trim().max(120).default('punches.csv'),
});

export const reopenSchema = z.object({ reason: text(REOPEN_REASON_MIN, REOPEN_REASON_MAX, `Write at least ${REOPEN_REASON_MIN} characters`) });
export const keepOpenSchema = z.object({ on: z.boolean() });
export const monthExportSchema = z.object({ kind: z.enum(['payroll', 'register']) });
