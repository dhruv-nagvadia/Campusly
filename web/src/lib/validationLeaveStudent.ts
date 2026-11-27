import { z } from 'zod';
import type { MANUAL_CLOSE_REASONS } from '@/domain/attendanceLeave';
import {
  CALL_OUTCOMES,
  CHANNELS,
  FOLLOW_NOTE_MAX,
  FOLLOW_NOTE_MIN,
  LEAVE_MAX_FILES,
  LEAVE_NOTE_MAX,
  LEAVE_NOTE_MIN,
  LEAVE_REASON_MAX,
  LEAVE_REASON_MIN,
  LEAVE_TEXT,
  REASON_TYPES,
  RECORD_CHANNELS,
} from '@/domain/attendanceLeave';
import { REQUIRED } from './validationStudents';

/**
 * Flow 13c rules for the mock server and the forms: apply, record, decide, cancel, follow-up call and close.
 * Brief: docs/flows/13-attendance-leave-proxy/c1 to c8. Messages are the exact copy of the screen docs.
 */

const DATE_TEXT = LEAVE_TEXT.dates;
const date = z.string({ error: DATE_TEXT }).regex(/^\d{4}-\d{2}-\d{2}$/, DATE_TEXT);

const reasonType = z.enum(REASON_TYPES, { error: 'Choose a reason type' });
const reason = z
  .string({ error: LEAVE_TEXT.reason })
  .trim()
  .min(LEAVE_REASON_MIN, LEAVE_TEXT.reason)
  .max(LEAVE_REASON_MAX, `Use ${LEAVE_REASON_MAX} characters or fewer`);
const note = (message: string) =>
  z
    .string({ error: message })
    .trim()
    .min(LEAVE_NOTE_MIN, message)
    .max(LEAVE_NOTE_MAX, `Use ${LEAVE_NOTE_MAX} characters or fewer`);
const files = z
  .array(
    z.object({
      name: z.string().trim().min(1, REQUIRED).max(120),
      size: z.number().int().nonnegative(),
    }),
  )
  .max(LEAVE_MAX_FILES, `Up to ${LEAVE_MAX_FILES} files`);

export const parentLeaveSchema = z.object({
  studentId: z.string().min(1, REQUIRED),
  from: date,
  to: date,
  reasonType,
  reason,
  files,
});

export const recordLeaveSchema = z.object({
  studentId: z.string().min(1, REQUIRED),
  from: date,
  to: date,
  reasonType,
  reason,
  channel: z
    .enum(CHANNELS)
    .refine(
      (v) => (RECORD_CHANNELS as readonly string[]).includes(v),
      'Choose Phone, Letter or In person',
    ),
  receivedOn: date,
  files,
});

export const leavePreviewSchema = z.object({
  studentId: z.string().min(1, REQUIRED),
  from: date,
  to: date,
});

/** A rejection needs a note; an approval may have one. */
export const decideLeaveSchema = z.object({
  decision: z.enum(['approve', 'reject'], { error: 'Choose Approve or Reject' }),
  note: z
    .string()
    .trim()
    .max(LEAVE_NOTE_MAX, `Use ${LEAVE_NOTE_MAX} characters or fewer`)
    .optional(),
});

export const cancelLeaveSchema = z.object({ note: note('Write why the leave is cancelled') });

export const logCallSchema = z.object({
  text: z
    .string({ error: REQUIRED })
    .trim()
    .min(FOLLOW_NOTE_MIN, 'Write what was said')
    .max(FOLLOW_NOTE_MAX, `Use ${FOLLOW_NOTE_MAX} characters or fewer`),
  outcome: z.enum(CALL_OUTCOMES, { error: 'Choose what happened' }),
});

export const closeFollowupSchema = z.object({
  reason: z.enum(
    ['by_staff', 'left_school'] as const satisfies readonly (typeof MANUAL_CLOSE_REASONS)[number][],
    { error: 'Choose a reason' },
  ),
});
