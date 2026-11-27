import { z } from 'zod';
import { isIsoDate } from '@/domain/academic';
import { BULK_REASON_MIN, ROLL_RULES, UNLOCK_REASON_MIN } from '@/domain/students';

/**
 * Flow 9 rules for the divisions page and the mock server (the same schemas on both sides).
 * Brief: docs/flows/9-student-records-import/0-requirements.md sections 4 and 13.
 */

export const PLACEMENT_REASON_MAX = 200;
export const PROBLEM_NOTE_MIN = 5;
export const PROBLEM_NOTE_MAX = 300;

const reasonText = (min: number) =>
  z
    .string()
    .trim()
    .min(min, `Say why, in at least ${min} characters`)
    .max(PLACEMENT_REASON_MAX, `Use ${PLACEMENT_REASON_MAX} characters or fewer`);

export const placeStudentsSchema = z.object({ classId: z.string().min(1, 'Choose a class') });

export const moveStudentSchema = z.object({
  enrolmentId: z.string().min(1),
  divisionId: z.string().min(1, 'Choose a division'),
  reason: z.string().trim().max(PLACEMENT_REASON_MAX, `Use ${PLACEMENT_REASON_MAX} characters or fewer`).optional(),
  pin: z.boolean().optional(),
});

export const bulkMoveSchema = z.object({
  fromDivisionId: z.string().min(1, 'Choose the division the students are in now'),
  enrolmentIds: z.array(z.string()).min(1, 'Choose at least one student'),
  divisionId: z.string().min(1, 'Choose the new division'),
  effective: z.string().refine(isIsoDate, 'Enter the date'),
  reason: reasonText(BULK_REASON_MIN),
});

export const pinSchema = z.object({ enrolmentId: z.string().min(1), pinned: z.boolean() });

export const balanceSchema = z.object({ classId: z.string().min(1, 'Choose a class') });

export const applyRollSchema = z.object({
  classId: z.string().min(1, 'Choose a class'),
  rule: z.enum(ROLL_RULES, { error: 'Choose a roll number rule' }).optional(),
  makeDefault: z.boolean().optional(),
});

export const unlockSchema = z.object({ reason: reasonText(UNLOCK_REASON_MIN) });

export const reportProblemSchema = z.object({
  note: z
    .string()
    .trim()
    .min(PROBLEM_NOTE_MIN, `Describe the problem in at least ${PROBLEM_NOTE_MIN} characters`)
    .max(PROBLEM_NOTE_MAX, `Use ${PROBLEM_NOTE_MAX} characters or fewer`),
});

/** The reason line shown under the reason field of a form, or null when it is long enough. */
export const reasonProblem = (value: string, min: number): string | null => (value.trim().length < min ? `Say why, in at least ${min} characters` : null);
