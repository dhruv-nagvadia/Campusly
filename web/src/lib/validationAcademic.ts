import { z } from 'zod';
import {
  CAPACITY_ERROR,
  CAPACITY_MAX,
  CAPACITY_MIN,
  DIVISION_NAME_MAX,
  ELECTIVE_NAME_MAX,
  EVENT_NAME_MAX,
  EVENT_NOTE_MAX,
  HOLIDAY_NAME_MAX,
  HOLIDAY_TYPES,
  isIsoDate,
  MAX_HOLIDAY_RANGE_DAYS,
  daysBetween,
  REOPEN_REASON_MAX,
  REOPEN_REASON_MIN,
  ROOM_CAPACITY_ERROR,
  ROOM_CAPACITY_MAX,
  ROOM_FLOOR_MAX,
  ROOM_NAME_MAX,
  ROOM_STATUSES,
  ROOM_TYPES,
  SATURDAY_RULES,
  termProblems,
  WORK_DAYS_ERROR,
  PICKABLE_WORK_DAYS,
} from '@/domain/academic';
import { BOARD_CODE_MAX, PERIODS_ERROR, PERIODS_MAX, SUBJECT_CODE_ERROR, SUBJECT_NAME_MAX, SUBJECT_TYPES } from '@/domain/boardPack';
import { BOARDS, CLASS_KEYS } from '@/domain/school';

/**
 * Flow 6 rules for forms and for the mock server (the same schemas as in flows 1 to 5).
 * Brief: docs/flows/6-academic-year-classes-subjects/0-requirements.md section 3.
 * A term problem is reported under "terms.0.start" so the form can show it under the right field.
 */

const dateField = (message: string) => z.string().refine(isIsoDate, message);

export const yearSchema = z
  .object({
    start: dateField('Enter the start date'),
    end: dateField('Enter the end date'),
    terms: z.array(z.object({ name: z.string(), start: z.string(), end: z.string() })),
    workingDays: z.array(z.enum(PICKABLE_WORK_DAYS)),
    saturdayRule: z.enum(SATURDAY_RULES, { error: 'Choose the Saturday rule' }),
    loadHolidays: z.boolean().optional(),
    startClasses: z.enum(['profile', 'copy', 'none']).optional(),
    copyFromYearId: z.string().optional(),
    confirmLength: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (isIsoDate(v.start) && isIsoDate(v.end) && v.end <= v.start) add('end', 'Must be after the start date');
    if (v.workingDays.length === 0 && v.saturdayRule === 'all_off') add('workingDays', WORK_DAYS_ERROR);
    if (v.startClasses === 'copy' && !v.copyFromYearId) add('copyFromYearId', 'Choose the year to copy from');
    if (isIsoDate(v.start) && isIsoDate(v.end) && v.end > v.start) {
      for (const [path, message] of Object.entries(termProblems(v.start, v.end, v.terms))) add(path, message);
    }
  });

export const yearStatusSchema = z
  .object({
    action: z.enum(['make_current', 'close', 'reopen']),
    reason: z.string().trim().max(REOPEN_REASON_MAX, `Use ${REOPEN_REASON_MAX} characters or fewer`).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.action === 'reopen' && (v.reason ?? '').length < REOPEN_REASON_MIN) {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: `Say why, in at least ${REOPEN_REASON_MIN} characters` });
    }
  });

export const holidaySchema = z
  .object({
    name: z.string().trim().min(2, 'Enter the holiday name').max(HOLIDAY_NAME_MAX, `Use ${HOLIDAY_NAME_MAX} characters or fewer`),
    type: z.enum(HOLIDAY_TYPES, { error: 'Choose the type' }),
    date: z.string().optional(),
    from: z.string().optional(),
    to: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    const range = !!(v.from || v.to);
    if (range) {
      if (!v.from || !isIsoDate(v.from)) add('from', 'Enter the first day');
      if (!v.to || !isIsoDate(v.to)) add('to', 'Enter the last day');
      if (v.from && v.to && isIsoDate(v.from) && isIsoDate(v.to)) {
        if (v.to < v.from) add('to', 'Must not be before the first day');
        else if (daysBetween(v.from, v.to) > MAX_HOLIDAY_RANGE_DAYS) add('to', 'A holiday can be at most a year long');
      }
    } else if (!v.date || !isIsoDate(v.date)) {
      add('date', 'Enter the date');
    }
  });

export const eventSchema = z.object({
  name: z.string().trim().min(2, 'Enter the event name').max(EVENT_NAME_MAX, `Use ${EVENT_NAME_MAX} characters or fewer`),
  date: dateField('Enter the date'),
  note: z.string().trim().max(EVENT_NOTE_MAX, `Use ${EVENT_NOTE_MAX} characters or fewer`).optional(),
  noTeaching: z.boolean(),
});

const capacityField = z
  .number({ error: CAPACITY_ERROR })
  .int(CAPACITY_ERROR)
  .min(CAPACITY_MIN, CAPACITY_ERROR)
  .max(CAPACITY_MAX, CAPACITY_ERROR);

export const divisionSchema = z.object({
  name: z.string().trim().min(1, 'Enter the division name').max(DIVISION_NAME_MAX, `Use ${DIVISION_NAME_MAX} characters or fewer`),
  capacity: capacityField,
  roomId: z.string().optional(),
  stream: z.string().optional(),
  confirmed: z.boolean().optional(),
});

export const defaultsSchema = z.object({ capacity: capacityField, prePrimary: capacityField });

export const classSchema = z.object({
  key: z.enum(CLASS_KEYS, { error: 'Choose a class' }),
  board: z.enum(BOARDS, { error: 'Choose the board' }),
});

export const classesCreateSchema = z
  .object({ source: z.enum(['profile', 'copy']), fromYearId: z.string().optional() })
  .superRefine((v, ctx) => {
    if (v.source === 'copy' && !v.fromYearId) ctx.addIssue({ code: 'custom', path: ['fromYearId'], message: 'Choose the year to copy from' });
  });

export const electiveSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter the group name').max(ELECTIVE_NAME_MAX, `Use ${ELECTIVE_NAME_MAX} characters or fewer`),
    stream: z.string(),
    chooseN: z.number({ error: 'Enter a whole number' }).int('Enter a whole number').min(1, 'Choose at least 1'),
    subjectIds: z.array(z.string()),
    periods: z.number({ error: PERIODS_ERROR }).int(PERIODS_ERROR).min(0, PERIODS_ERROR).max(PERIODS_MAX, PERIODS_ERROR),
  })
  .superRefine((v, ctx) => {
    if (new Set(v.subjectIds).size < 2) ctx.addIssue({ code: 'custom', path: ['subjectIds'], message: 'A group needs at least two subjects' });
    else if (v.chooseN >= new Set(v.subjectIds).size) ctx.addIssue({ code: 'custom', path: ['chooseN'], message: 'Must be fewer than the subjects in the group' });
  });

export const subjectSchema = z.object({
  name: z.string().trim().min(2, 'Enter the subject name').max(SUBJECT_NAME_MAX, `Use ${SUBJECT_NAME_MAX} characters or fewer`),
  nameGu: z.string().trim().max(SUBJECT_NAME_MAX, `Use ${SUBJECT_NAME_MAX} characters or fewer`).optional(),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2,4}$/, SUBJECT_CODE_ERROR)
    .transform((v) => v.toUpperCase()),
  boardCode: z.string().trim().max(BOARD_CODE_MAX, `Use ${BOARD_CODE_MAX} characters or fewer`).optional(),
  type: z.enum(SUBJECT_TYPES, { error: 'Choose the type' }),
  active: z.boolean().optional(),
});

const periodsField = z.number({ error: PERIODS_ERROR }).int(PERIODS_ERROR).min(0, PERIODS_ERROR).max(PERIODS_MAX, PERIODS_ERROR);

export const periodsSchema = z.object({
  cells: z
    .array(
      z.object({
        classId: z.string().min(1),
        stream: z.string(),
        subjectId: z.string().min(1),
        periods: periodsField.nullable(),
        boardCode: z.string().trim().max(BOARD_CODE_MAX, `Use ${BOARD_CODE_MAX} characters or fewer`).nullable().optional(),
      }),
    )
    .min(1, 'Nothing to save'),
});

export const overrideSchema = z.object({
  cells: z.array(z.object({ subjectId: z.string().min(1), periods: periodsField.nullable() })),
});

export const roomSchema = z.object({
  name: z.string().trim().min(1, 'Enter the room name').max(ROOM_NAME_MAX, `Use ${ROOM_NAME_MAX} characters or fewer`),
  type: z.enum(ROOM_TYPES, { error: 'Choose the room type' }),
  floor: z.string().trim().max(ROOM_FLOOR_MAX, `Use ${ROOM_FLOOR_MAX} characters or fewer`).optional(),
  capacity: z.number({ error: ROOM_CAPACITY_ERROR }).int(ROOM_CAPACITY_ERROR).min(1, ROOM_CAPACITY_ERROR).max(ROOM_CAPACITY_MAX, ROOM_CAPACITY_ERROR),
  canBeHome: z.boolean(),
  status: z.enum(ROOM_STATUSES),
});
