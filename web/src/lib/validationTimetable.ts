import { z } from 'zod';
import { isIsoDate } from '@/domain/academic';
import { APPLIES_TO, CHANGE_REASON_MAX, CHANGE_REASON_MIN, isRuleValue, RULE_ERROR, SLOT_TYPES, TT_DAYS, WEEK_KEYS } from '@/domain/timetable';

/**
 * Flow 7 rules for forms and for the mock server (the same schemas on both sides).
 * Brief: docs/flows/7-allocation-bell-timetable/0-requirements.md section 3.
 * A schedule is checked with scheduleProblems() in the domain, which needs the year, so it is not a schema.
 */

const effective = z.string().refine(isIsoDate, 'Enter the date').optional();
const reason = z.string().trim().max(CHANGE_REASON_MAX, `Use ${CHANGE_REASON_MAX} characters or fewer`).optional();

export const subjectTeacherSchema = z.object({
  part: z.enum(['whole', 'theory', 'practical']),
  staffId: z.string().nullable(),
  effective,
  reason,
});

export const splitSchema = z.object({
  parts: z
    .array(z.object({ part: z.enum(['theory', 'practical']), periods: z.number().int().min(1, 'Enter the periods'), staffId: z.string().min(1, 'Choose a teacher') }))
    .nullable(),
  effective,
  reason,
});

export const classTeacherSchema = z.object({ role: z.enum(['class', 'co']), staffId: z.string().nullable(), confirm: z.boolean().optional(), effective, reason });

export const subjectsOfTeacherSchema = z.object({ subjectIds: z.array(z.string()) });

export const teachersOfSubjectSchema = z.object({ staffIds: z.array(z.string()) });

export const fillAllocationSchema = z.object({ divisionIds: z.array(z.string()).min(1, 'Choose at least one class') });

export const reasonProblem = (value: string | undefined): string | null => ((value ?? '').trim().length < CHANGE_REASON_MIN ? `Say why, in at least ${CHANGE_REASON_MIN} characters` : null);

export const bellSchema = z.object({
  name: z.string(),
  appliesTo: z.enum(APPLIES_TO, { error: 'Choose the classes' }),
  days: z.array(z.enum(TT_DAYS)),
  validFrom: z.string(),
  validUntil: z.string().nullable().optional(),
  slots: z.array(z.object({ type: z.enum(SLOT_TYPES), name: z.string(), start: z.string(), end: z.string() })),
});

const ruleField = z.number({ error: RULE_ERROR }).refine(isRuleValue, RULE_ERROR);

export const rulesSchema = z.object({
  maxPerDay: ruleField,
  maxPerWeek: ruleField,
  maxInRow: ruleField,
  maxSubjectPerDay: ruleField,
  alternate: z.object({ primary: z.boolean(), upper: z.boolean() }),
  weekAStart: z.string().nullable(),
  designationLimits: z.record(z.string(), ruleField),
});

export const placeSchema = z.object({
  day: z.enum(TT_DAYS),
  slot: z.string().min(1),
  week: z.enum(WEEK_KEYS),
  subjectId: z.string().min(1, 'Choose a subject'),
  part: z.enum(['whole', 'theory', 'practical']).optional(),
  roomId: z.string().nullable().optional(),
  double: z.boolean().optional(),
  confirm: z.boolean().optional(),
});

export const publishSchema = z.object({ effectiveFrom: z.string().refine(isIsoDate, 'Enter the date'), anyway: z.boolean().optional() });
