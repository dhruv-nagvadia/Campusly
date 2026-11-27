import { z } from 'zod';
import { ALERT_TARGETS, ATTENDANCE_GROUPS, FREEZE_REASON_MAX, FREEZE_REASON_MIN, MAX_CORRECTION_LINES, REASON_MAX, REASON_MIN, REMARK_MAX, timeOk } from '@/domain/attendance';
import { REQUIRED } from './validationStudents';

/**
 * Flow 13b rules for the mock server (and the screens that need them): the register save, the correction, the rules and the freeze.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md section 3.
 */

export const DATE_TEXT = 'Check the date';
const date = z.string({ error: DATE_TEXT }).regex(/^\d{4}-\d{2}-\d{2}$/, DATE_TEXT);
const remark = z.string().trim().max(REMARK_MAX, `Use ${REMARK_MAX} characters or fewer`).optional();

export const saveRegisterSchema = z.object({
  date,
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1, REQUIRED),
        // 'P' only for a child pre-filled as Leave who came to school (13c)
        status: z.enum(['A', 'L', 'H', 'P'], { error: 'Choose Absent, Late or Half day' }),
        remark,
        arrivedAt: z
          .string()
          .refine((v) => v === '' || timeOk(v), 'Enter the time as HH:MM')
          .optional(),
      }),
    )
    .max(500, 'Too many rows'),
  clientRequestId: z.string().min(8, REQUIRED).max(80),
});

const reasonText = z
  .string({ error: REQUIRED })
  .trim()
  .min(REASON_MIN, `Write at least ${REASON_MIN} characters`)
  .max(REASON_MAX, `Use ${REASON_MAX} characters or fewer`);

export const correctionSchema = z.object({
  divisionId: z.string().min(1, REQUIRED),
  date,
  lines: z
    .array(z.object({ studentId: z.string().min(1, REQUIRED), newStatus: z.enum(['P', 'A', 'L', 'H'], { error: 'Choose a status' }), remark }))
    .min(1, 'Add at least one student.')
    .max(MAX_CORRECTION_LINES, `Up to ${MAX_CORRECTION_LINES} students in one request`),
  reason: reasonText,
});

const rulesShape = z.object({
  cutoff: z.string({ error: REQUIRED }),
  approval: z.boolean(),
  directDays: z.number({ error: 'Enter whole days from 1 to 30' }),
  minPercent: z.number({ error: 'Enter a whole number from 1 to 100' }),
  warnPercent: z.number({ error: 'Enter a whole number' }),
  minDays: z.number({ error: 'Enter whole days from 5 to 60' }),
  alertTime: z.string({ error: REQUIRED }).optional(),
  alertTo: z.enum(ALERT_TARGETS, { error: 'Choose who gets the alert' }).optional(),
  followDays: z.number({ error: 'Enter whole days' }).optional(),
  followLevel2: z.number({ error: 'Enter whole days' }).optional(),
  followLevel3: z.number({ error: 'Enter whole days' }).optional(),
  followCallDays: z.number({ error: 'Enter whole days' }).optional(),
  followCountsLeave: z.boolean().optional(),
  leaveCountsPresent: z.boolean().optional(),
  longLeaveDays: z.number({ error: 'Enter whole days' }).optional(),
  explainDays: z.number({ error: 'Enter whole days' }).optional(),
  leaveToday: z.boolean().optional(),
  lateWarn: z.number({ error: 'Enter whole days' }).optional(),
  periodGroups: z.array(z.enum(ATTENDANCE_GROUPS)).max(3).optional(),
});

export const rulesSchema = z.object({
  rules: rulesShape,
  overrides: z.array(z.object({ group: z.enum(ATTENDANCE_GROUPS), cutoff: z.string().nullable() })).max(3),
  confirm: z.boolean().optional(),
});

export const freezeSchema = z.object({
  classId: z.string().nullable(),
  until: date,
  reason: z.string().trim().max(FREEZE_REASON_MAX, `Use ${FREEZE_REASON_MAX} characters or fewer`).optional().default(''),
  clear: z.boolean().optional(),
});

export const FREEZE_REASON_ERROR = `Write at least ${FREEZE_REASON_MIN} characters`;

/** Flow 13f: one period register. Only Absent and Late are sent; 'P' only for a child pre-filled as Leave who is in the room. */
export const savePeriodSchema = z.object({
  date,
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1, REQUIRED),
        status: z.enum(['A', 'L', 'P'], { error: 'Choose Absent or Late' }),
        arrivedAt: z
          .string()
          .refine((v) => v === '' || timeOk(v), 'Enter the time as HH:MM')
          .optional(),
      }),
    )
    .max(500, 'Too many rows'),
  clientRequestId: z.string().min(8, REQUIRED).max(80),
});

/** Flow 13f: the opening attendance file as the screen read it (headers and cells). */
export const openingAttendanceSchema = z.object({
  fileName: z.string({ error: REQUIRED }),
  headers: z.array(z.string()),
  rows: z.array(z.array(z.string().nullable())),
});
