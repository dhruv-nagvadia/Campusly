import { addDaysIso, daysBetween, isIsoDate, weekdayOf } from './academic';
import { CLASS_LABELS, classIndex, isPrePrimary, type ClassKey, type WeekDay } from './school';

/**
 * Flow 7 rules: bell schedules, timetable rules, weekly limits, placement checks and the weekly grid.
 * Pure functions: the screens and the mock server use the same ones. Times are "HH:MM" text, dates are
 * "yyyy-mm-dd". Brief: docs/flows/7-allocation-bell-timetable/0-requirements.md
 */

/* ---------- days and class groups ---------- */

export const TT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const satisfies readonly WeekDay[];
export type TtDay = (typeof TT_DAYS)[number];
export const TT_DAY_LABELS: Record<TtDay, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
export const WEEKDAYS_MON_FRI: readonly TtDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

/** Pre-primary has no period timetable (BR-10-09). Classes 1 to 5 are Primary, the rest are Middle, Secondary and Senior. */
export const CLASS_GROUPS = ['primary', 'upper'] as const;
export type ClassGroup = (typeof CLASS_GROUPS)[number];
export const CLASS_GROUP_LABELS: Record<ClassGroup, string> = { primary: 'Primary 1-5', upper: 'Middle and Secondary 6-12' };

export const classGroupOf = (key: ClassKey): ClassGroup | null => (isPrePrimary(key) ? null : classIndex(key) <= classIndex('5') ? 'primary' : 'upper');

export const APPLIES_TO = ['primary', 'upper', 'all'] as const;
export type AppliesTo = (typeof APPLIES_TO)[number];
export const APPLIES_TO_LABELS: Record<AppliesTo, string> = { primary: 'Primary Classes 1-5', upper: 'Middle and Secondary 6-12', all: 'All classes' };
export const appliesToGroup = (applies: AppliesTo, group: ClassGroup): boolean => applies === 'all' || applies === group;
export const appliesOverlap = (a: AppliesTo, b: AppliesTo): boolean => a === 'all' || b === 'all' || a === b;

/* ---------- times ---------- */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isTime = (v: string): boolean => TIME_RE.test(v);
export const toMinutes = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMinutes = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** "09:40" -> "9:40 am". */
export function timeText(t: string): string {
  const m = toMinutes(t);
  const h = Math.floor(m / 60);
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export const rangeText = (start: string, end: string): string => `${timeText(start)} to ${timeText(end)}`;

/* ---------- bell schedules ---------- */

export const SLOT_TYPES = ['assembly', 'period', 'break', 'lunch', 'zero', 'extra'] as const;
export type SlotType = (typeof SLOT_TYPES)[number];
export const SLOT_TYPE_LABELS: Record<SlotType, string> = { assembly: 'Assembly', period: 'Period', break: 'Break', lunch: 'Lunch', zero: 'Zero period', extra: 'Extra class' };
export const SLOT_LETTERS: Record<SlotType, string> = { assembly: 'A', period: 'P', break: 'B', lunch: 'L', zero: 'Z', extra: 'E' };
export const TEACHING_SLOT_TYPES: readonly SlotType[] = ['period', 'zero', 'extra'];
export const isTeachingSlot = (t: SlotType): boolean => TEACHING_SLOT_TYPES.includes(t);

export const MAX_TEACHING_SLOTS = 10;
export const SCHEDULE_NAME_MAX = 60;
export const SLOT_NAME_MAX = 20;

/** A replacement of a teacher in a running year needs a reason of this length. */
export const CHANGE_REASON_MIN = 5;
export const CHANGE_REASON_MAX = 200;

export interface SlotInput {
  type: SlotType;
  /** Optional for periods (they are named P1, P2 ...); used as the label of breaks and assemblies. */
  name: string;
  start: string;
  end: string;
}

export interface Slot extends SlotInput {
  /** P1, Z1, E1 for teaching slots. The name (or the type) for the others. */
  label: string;
}

/** Orders slots by time and names the teaching ones P1, P2 ..., Z1 ... and E1 ... in time order. */
export function labelSlots(slots: readonly SlotInput[]): Slot[] {
  const sorted = [...slots].sort((a, b) => (isTime(a.start) && isTime(b.start) ? toMinutes(a.start) - toMinutes(b.start) : 0));
  const count: Partial<Record<SlotType, number>> = {};
  return sorted.map((s) => {
    if (isTeachingSlot(s.type)) {
      const n = (count[s.type] ?? 0) + 1;
      count[s.type] = n;
      return { ...s, label: `${SLOT_LETTERS[s.type]}${n}` };
    }
    return { ...s, label: s.name.trim() || SLOT_TYPE_LABELS[s.type] };
  });
}

export const teachingSlots = (slots: readonly Slot[]): Slot[] => slots.filter((s) => isTeachingSlot(s.type));

export interface ScheduleInput {
  name: string;
  appliesTo: AppliesTo;
  days: TtDay[];
  validFrom: string;
  validUntil?: string | null;
  slots: SlotInput[];
}

export const SCHEDULE_ERRORS = {
  name: 'Enter the schedule name',
  nameLong: `Use ${SCHEDULE_NAME_MAX} characters or fewer`,
  days: 'Pick at least one day',
  validFrom: 'Enter a valid date',
  validUntil: 'Must not be before the start date',
  outsideYear: (yearName: string): string => `Must be inside ${yearName}`,
  noPeriod: 'Add at least one period',
  tooMany: `Use ${MAX_TEACHING_SLOTS} teaching slots or fewer in a day`,
  slotName: `Use ${SLOT_NAME_MAX} characters or fewer`,
  time: 'Enter a time',
  endBeforeStart: 'End time must be after start time',
  overlap: 'Overlaps the slot before it',
} as const;

/**
 * Problems per field, keyed "name", "days", "validFrom", "validUntil", "slots" (for the list as a whole) and
 * "slots.0.start", "slots.0.end", "slots.0.name" per row (row numbers follow the order given). Empty when fine.
 */
export function scheduleProblems(input: ScheduleInput, year: { name: string; start: string; end: string }): Record<string, string> {
  const out: Record<string, string> = {};
  const name = input.name.trim();
  if (!name) out.name = SCHEDULE_ERRORS.name;
  else if (name.length > SCHEDULE_NAME_MAX) out.name = SCHEDULE_ERRORS.nameLong;
  if (input.days.length === 0) out.days = SCHEDULE_ERRORS.days;
  if (!isIsoDate(input.validFrom)) out.validFrom = SCHEDULE_ERRORS.validFrom;
  else if (input.validFrom < year.start || input.validFrom > year.end) out.validFrom = SCHEDULE_ERRORS.outsideYear(year.name);
  if (input.validUntil) {
    if (!isIsoDate(input.validUntil)) out.validUntil = SCHEDULE_ERRORS.validFrom;
    else if (isIsoDate(input.validFrom) && input.validUntil < input.validFrom) out.validUntil = SCHEDULE_ERRORS.validUntil;
    else if (input.validUntil > year.end) out.validUntil = SCHEDULE_ERRORS.outsideYear(year.name);
  }
  const rows = input.slots.map((s, i) => ({ s, i }));
  for (const { s, i } of rows) {
    if (s.name.trim().length > SLOT_NAME_MAX) out[`slots.${i}.name`] = SCHEDULE_ERRORS.slotName;
    if (!isTime(s.start)) out[`slots.${i}.start`] = SCHEDULE_ERRORS.time;
    if (!isTime(s.end)) out[`slots.${i}.end`] = SCHEDULE_ERRORS.time;
    else if (isTime(s.start) && toMinutes(s.end) <= toMinutes(s.start)) out[`slots.${i}.end`] = SCHEDULE_ERRORS.endBeforeStart;
  }
  const timed = rows.filter(({ s }) => isTime(s.start) && isTime(s.end) && toMinutes(s.end) > toMinutes(s.start)).sort((a, b) => toMinutes(a.s.start) - toMinutes(b.s.start));
  for (let k = 1; k < timed.length; k++) {
    const prev = timed[k - 1];
    const cur = timed[k];
    if (prev && cur && toMinutes(cur.s.start) < toMinutes(prev.s.end)) out[`slots.${cur.i}.start`] ??= SCHEDULE_ERRORS.overlap;
  }
  const teaching = input.slots.filter((s) => isTeachingSlot(s.type)).length;
  if (!input.slots.some((s) => s.type === 'period')) out.slots = SCHEDULE_ERRORS.noPeriod;
  else if (teaching > MAX_TEACHING_SLOTS) out.slots = SCHEDULE_ERRORS.tooMany;
  return out;
}

export const scheduleSpan = (slots: readonly Slot[]): { start: string; end: string } | null => {
  const timed = slots.filter((s) => isTime(s.start) && isTime(s.end));
  const first = timed[0];
  const last = timed[timed.length - 1];
  return first && last ? { start: first.start, end: last.end } : null;
};

export interface ScheduleLike {
  id: string;
  appliesTo: AppliesTo;
  days: readonly TtDay[];
  validFrom: string;
  validUntil?: string | null;
}

const farFuture = '9999-12-31';

/** Two schedules share classes, a day and a date. */
export const schedulesConflict = (a: ScheduleLike, b: ScheduleLike): boolean =>
  a.id !== b.id &&
  appliesOverlap(a.appliesTo, b.appliesTo) &&
  a.days.some((d) => b.days.includes(d)) &&
  a.validFrom <= (b.validUntil || farFuture) &&
  b.validFrom <= (a.validUntil || farFuture);

/** The schedule of a class group on a weekday and date, or null. */
export function scheduleFor<T extends ScheduleLike>(schedules: readonly T[], group: ClassGroup, day: TtDay, date: string): T | null {
  return schedules.find((s) => appliesToGroup(s.appliesTo, group) && s.days.includes(day) && s.validFrom <= date && date <= (s.validUntil || farFuture)) ?? null;
}

/** "Valid 15 Oct 2026 to 15 Feb 2027" parts. */
export const hasValidity = (s: ScheduleLike, year: { start: string; end: string }): boolean => s.validFrom > year.start || (!!s.validUntil && s.validUntil < year.end);

/** The standard schedules a school can start from. Times are starter values. */
export function standardSchedules(): { name: string; appliesTo: AppliesTo; days: TtDay[]; slots: SlotInput[] }[] {
  const p = (start: string, end: string): SlotInput => ({ type: 'period', name: '', start, end });
  return [
    {
      name: 'Primary · Mon-Fri',
      appliesTo: 'primary',
      days: [...WEEKDAYS_MON_FRI],
      slots: [
        { type: 'assembly', name: 'Assembly', start: '08:00', end: '08:15' },
        p('08:15', '08:55'),
        p('08:55', '09:35'),
        p('09:35', '10:15'),
        { type: 'break', name: 'Break', start: '10:15', end: '10:35' },
        p('10:35', '11:15'),
        p('11:15', '11:55'),
        { type: 'lunch', name: 'Lunch', start: '11:55', end: '12:25' },
        p('12:25', '13:05'),
        p('13:05', '13:45'),
      ],
    },
    {
      name: 'Middle and Secondary · Mon-Fri',
      appliesTo: 'upper',
      days: [...WEEKDAYS_MON_FRI],
      slots: [
        { type: 'assembly', name: 'Assembly', start: '07:45', end: '08:00' },
        p('08:00', '08:40'),
        p('08:40', '09:20'),
        p('09:20', '10:00'),
        { type: 'break', name: 'Break', start: '10:00', end: '10:20' },
        p('10:20', '11:00'),
        p('11:00', '11:40'),
        p('11:40', '12:20'),
        { type: 'lunch', name: 'Lunch', start: '12:20', end: '12:50' },
        p('12:50', '13:30'),
        p('13:30', '14:10'),
      ],
    },
    {
      name: 'Saturday',
      appliesTo: 'all',
      days: ['Sat'],
      slots: [p('08:00', '08:40'), p('08:40', '09:20'), p('09:20', '10:00'), { type: 'break', name: 'Break', start: '10:00', end: '10:20' }, p('10:20', '11:00'), p('11:00', '11:40')],
    },
  ];
}

/* ---------- alternate weeks ---------- */

export const WEEK_KEYS = ['both', 'A', 'B'] as const;
export type WeekKey = (typeof WEEK_KEYS)[number];
export type PlainWeek = 'A' | 'B';

/** Monday of the calendar week of a date. */
export const mondayOf = (date: string): string => {
  const w = weekdayOf(date);
  return addDaysIso(date, w === 0 ? -6 : 1 - w);
};

/** Week A or B, alternating by calendar week from the Monday on or before `weekAStart` (holidays do not shift it). */
export function plainWeekOf(date: string, weekAStart: string): PlainWeek {
  const weeks = Math.floor(daysBetween(mondayOf(weekAStart), mondayOf(date)) / 7);
  return weeks % 2 === 0 ? 'A' : 'B';
}

export const weeksOverlap = (a: WeekKey, b: WeekKey): boolean => a === 'both' || b === 'both' || a === b;

/* ---------- rules and limits ---------- */

export const RULE_MIN = 1;
export const RULE_MAX = 59;
export const RULE_ERROR = 'Every rule must be a number between 1 and 59';
export const isRuleValue = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= RULE_MIN && n <= RULE_MAX;

export interface TimetableRules {
  maxPerDay: number;
  maxPerWeek: number;
  maxInRow: number;
  maxSubjectPerDay: number;
  alternate: Record<ClassGroup, boolean>;
  /** A date in the Monday of Week A. */
  weekAStart: string | null;
}

export const DEFAULT_RULES: TimetableRules = { maxPerDay: 7, maxPerWeek: 32, maxInRow: 3, maxSubjectPerDay: 2, alternate: { primary: false, upper: false }, weekAStart: null };

/** Starter weekly limits by designation (SRS BR-09-02, US-09-06). Confirm with a school. */
export const LIMIT_STARTERS: { name: string; limit: number }[] = [
  { name: 'Principal', limit: 6 },
  { name: 'Vice Principal', limit: 12 },
  { name: 'Coordinator', limit: 20 },
  { name: 'PGT Teacher', limit: 30 },
  { name: 'TGT Teacher', limit: 32 },
  { name: 'PRT Teacher', limit: 32 },
];
export const GENERAL_LIMIT = 32;
export const limitStarterFor = (designationName: string): number => LIMIT_STARTERS.find((l) => l.name === designationName)?.limit ?? GENERAL_LIMIT;
export const STARTER_LIMIT_NOTE = 'Starter values. Confirm with your school.';

/* ---------- special rooms ---------- */

/** Which room type a subject needs, by subject code (brief 3h). A subject not listed uses the home room of the division. */
export const SUBJECT_ROOM_TYPE: Record<string, 'lab' | 'computer_lab' | 'ground'> = {
  PHY: 'lab',
  CHE: 'lab',
  BIO: 'lab',
  SCI: 'lab',
  COM: 'computer_lab',
  IT: 'computer_lab',
  CS: 'computer_lab',
  IP: 'computer_lab',
  PE: 'ground',
};

/** Divisions that may use a ground or hall at the same time (shared room). */
export const SHARED_ROOM_DIVISIONS = 3;

/* ---------- placement checks ---------- */

export interface PlacedCell {
  divisionId: string;
  day: TtDay;
  /** P1, Z1, E1 ... */
  slot: string;
  week: WeekKey;
  subjectId: string;
  staffId: string | null;
  roomId: string | null;
  /** Minutes from midnight on the date the grid is read for. */
  start: number;
  end: number;
  part?: 'whole' | 'theory' | 'practical';
  /** The elective group when the cell is one subject of a block. */
  blockId?: string;
  double?: boolean;
}

export type ProblemKind = 'teacher_clash' | 'teacher_busy' | 'room_clash' | 'day_limit' | 'week_limit' | 'in_row' | 'subject_day' | 'no_teacher' | 'over_required';

export interface Problem {
  kind: ProblemKind;
  severity: 'hard' | 'soft';
  message: string;
}

export interface CheckContext {
  rules: TimetableRules;
  /** Weekly limit of a teacher (personal limit, else the designation's). */
  limitOf: (staffId: string) => number;
  staffName: (staffId: string) => string;
  divisionLabel: (divisionId: string) => string;
  roomName: (roomId: string) => string;
  subjectName: (subjectId: string) => string;
  /** How many divisions may use the room at the same time (1 for a normal room). */
  roomShare: (roomId: string) => number;
  /** "Demo School Vesu" when the teacher is teaching at another school of the Trust at this time. */
  busyElsewhere: (staffId: string, day: TtDay, week: WeekKey, start: number, end: number) => string | null;
  /** Periods per week the division needs of this subject. */
  required: (divisionId: string, subjectId: string) => number;
}

/** Placed cells indexed by teacher, room and division, so a check does not scan the whole school. */
export class CellBook {
  private readonly staff = new Map<string, PlacedCell[]>();
  private readonly room = new Map<string, PlacedCell[]>();
  private readonly division = new Map<string, PlacedCell[]>();

  constructor(cells: readonly PlacedCell[] = []) {
    for (const c of cells) this.add(c);
  }

  private static push(map: Map<string, PlacedCell[]>, key: string | null, cell: PlacedCell): void {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(cell);
    else map.set(key, [cell]);
  }

  private static drop(map: Map<string, PlacedCell[]>, key: string | null, cell: PlacedCell): void {
    if (!key) return;
    const list = map.get(key);
    if (!list) return;
    const at = list.indexOf(cell);
    if (at >= 0) list.splice(at, 1);
  }

  add(cell: PlacedCell): void {
    CellBook.push(this.staff, cell.staffId, cell);
    CellBook.push(this.room, cell.roomId, cell);
    CellBook.push(this.division, cell.divisionId, cell);
  }

  remove(cell: PlacedCell): void {
    CellBook.drop(this.staff, cell.staffId, cell);
    CellBook.drop(this.room, cell.roomId, cell);
    CellBook.drop(this.division, cell.divisionId, cell);
  }

  ofStaff(staffId: string): readonly PlacedCell[] {
    return this.staff.get(staffId) ?? [];
  }

  ofRoom(roomId: string): readonly PlacedCell[] {
    return this.room.get(roomId) ?? [];
  }

  ofDivision(divisionId: string): readonly PlacedCell[] {
    return this.division.get(divisionId) ?? [];
  }
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }): boolean => a.start < b.end && b.start < a.end;

/** The length of the run of back-to-back periods that a teacher would have including `cand` (a break or lunch ends a run). */
function runLength(mine: readonly { start: number; end: number }[], cand: { start: number; end: number }): number {
  const sorted = [...mine, cand].sort((a, b) => a.start - b.start);
  const at = sorted.indexOf(cand);
  let n = 1;
  for (let i = at; i > 0; i--) {
    const cur = sorted[i];
    const prev = sorted[i - 1];
    if (cur && prev && cur.start <= prev.end) n++;
    else break;
  }
  for (let i = at; i < sorted.length - 1; i++) {
    const cur = sorted[i];
    const next = sorted[i + 1];
    if (cur && next && next.start <= cur.end) n++;
    else break;
  }
  return n;
}

/** True when two cells are the same division, day and slot in weeks that overlap (one replaces the other). */
export const isSameSlot = (a: PlacedCell, b: PlacedCell): boolean => a.divisionId === b.divisionId && a.day === b.day && a.slot === b.slot && weeksOverlap(a.week, b.week);

/**
 * Everything wrong with putting `cand` into the timetable next to the cells of `book`. Cells for which `skip`
 * is true (the one being replaced, or the other subjects of the same elective block) are left out.
 * Hard problems block the placement, soft ones warn (BR-10-03).
 */
export function placementProblems(cand: PlacedCell, book: CellBook, ctx: CheckContext, skip: (o: PlacedCell) => boolean = (o) => isSameSlot(o, cand)): Problem[] {
  const out: Problem[] = [];
  const rules = ctx.rules;
  const live = (list: readonly PlacedCell[]): PlacedCell[] => list.filter((o) => !skip(o));

  if (cand.staffId) {
    const staffId = cand.staffId;
    const name = ctx.staffName(staffId);
    const mineAll = live(book.ofStaff(staffId));
    const sameDay = mineAll.filter((o) => o.day === cand.day && weeksOverlap(o.week, cand.week));
    const clash = sameDay.find((o) => overlaps(o, cand));
    if (clash) out.push({ kind: 'teacher_clash', severity: 'hard', message: `${name} is teaching ${ctx.divisionLabel(clash.divisionId)} at this time` });
    const away = ctx.busyElsewhere(staffId, cand.day, cand.week, cand.start, cand.end);
    if (away) out.push({ kind: 'teacher_busy', severity: 'hard', message: `Busy at ${away} at this time` });
    if (sameDay.length + 1 > rules.maxPerDay) out.push({ kind: 'day_limit', severity: 'hard', message: `${name} would teach ${sameDay.length + 1} periods on ${TT_DAY_LABELS[cand.day]} (limit ${rules.maxPerDay})` });
    const inRow = runLength(sameDay.filter((o) => !overlaps(o, cand)), cand);
    if (inRow > rules.maxInRow) out.push({ kind: 'in_row', severity: 'hard', message: `${name} would teach ${inRow} periods in a row (limit ${rules.maxInRow})` });
    for (const wk of ['A', 'B'] as const) {
      if (!weeksOverlap(cand.week, wk)) continue;
      const load = mineAll.filter((o) => weeksOverlap(o.week, wk)).length + 1;
      const limit = ctx.limitOf(staffId);
      if (load > limit) {
        out.push({ kind: 'week_limit', severity: 'hard', message: `${name} would have ${load} periods in the week (limit ${limit})` });
        break;
      }
    }
  }

  if (cand.roomId) {
    const roomId = cand.roomId;
    const users = live(book.ofRoom(roomId)).filter((o) => o.day === cand.day && weeksOverlap(o.week, cand.week) && overlaps(o, cand) && o.divisionId !== cand.divisionId);
    const divisions = new Set(users.map((o) => o.divisionId));
    if (divisions.size >= ctx.roomShare(roomId)) {
      const first = users[0];
      out.push({ kind: 'room_clash', severity: 'hard', message: `${ctx.roomName(roomId)} is used by ${first ? ctx.divisionLabel(first.divisionId) : 'another class'} at this time` });
    }
  }

  const mineDivision = live(book.ofDivision(cand.divisionId)).filter((o) => o.subjectId === cand.subjectId);
  const today = mineDivision.filter((o) => o.day === cand.day && weeksOverlap(o.week, cand.week)).length + 1;
  if (today > rules.maxSubjectPerDay) {
    out.push({ kind: 'subject_day', severity: 'soft', message: `${ctx.subjectName(cand.subjectId)} would be ${today} times on ${TT_DAY_LABELS[cand.day]} (limit ${rules.maxSubjectPerDay})` });
  }
  const placed = mineDivision.filter((o) => weeksOverlap(o.week, cand.week)).length + 1;
  const need = ctx.required(cand.divisionId, cand.subjectId);
  if (placed > need) out.push({ kind: 'over_required', severity: 'soft', message: `${ctx.subjectName(cand.subjectId)} would have ${placed} periods in the week (needs ${need})` });
  return out;
}

export const hardProblems = (p: readonly Problem[]): Problem[] => p.filter((x) => x.severity === 'hard');
export const softProblems = (p: readonly Problem[]): Problem[] => p.filter((x) => x.severity === 'soft');

/* ---------- auto-fill ---------- */

export interface GridCell {
  day: TtDay;
  slot: string;
  start: number;
  end: number;
}

type PartKey = 'whole' | 'theory' | 'practical';

export interface FillNeed {
  subjectId: string;
  part: PartKey;
  staffId: string | null;
  /** Rooms to try in order, null for the home room of the division (no booking). */
  rooms: (string | null)[];
  /** Periods still to place in each week. */
  remaining: number;
  /** Try a double period first. */
  double?: boolean;
  /** An elective block: every subject of the group goes into the same cell. */
  block?: { blockId: string; members: { subjectId: string; part: PartKey; staffId: string | null; rooms: (string | null)[] }[] };
}

export interface FillResult {
  placed: PlacedCell[];
  /** Periods that could not be placed without breaking a rule, per subject. */
  missed: { subjectId: string; count: number }[];
}

/**
 * Fills empty cells of one division. Never touches a cell that is already placed, breaks no hard rule and no
 * soft rule, places blocks and doubles first, and spreads a subject over the days. `weeks` lists the weeks to fill
 * (["both"], or ["A", "B"] for an alternate-week group). The placed cells are added to `book`.
 */
export function autoFill(
  divisionId: string,
  grid: readonly GridCell[],
  taken: ReadonlySet<string>,
  needs: readonly FillNeed[],
  weeks: readonly WeekKey[],
  book: CellBook,
  ctx: CheckContext,
): FillResult {
  const placed: PlacedCell[] = [];
  const missed = new Map<string, number>();
  const key = (g: GridCell, w: WeekKey): string => `${g.day}|${g.slot}|${w}`;
  const used = new Set(taken);
  const counts = new Map<string, number>();
  const bump = (w: WeekKey, day: TtDay, subjectId: string): void => {
    counts.set(`${w}|${day}`, (counts.get(`${w}|${day}`) ?? 0) + 1);
    counts.set(`${w}|${day}|${subjectId}`, (counts.get(`${w}|${day}|${subjectId}`) ?? 0) + 1);
  };
  for (const c of book.ofDivision(divisionId)) bump(c.week, c.day, c.subjectId);

  const order = (w: WeekKey, subjectId: string) => (a: GridCell, b: GridCell): number => {
    const sa = counts.get(`${w}|${a.day}|${subjectId}`) ?? 0;
    const sb = counts.get(`${w}|${b.day}|${subjectId}`) ?? 0;
    if (sa !== sb) return sa - sb;
    const da = counts.get(`${w}|${a.day}`) ?? 0;
    const db = counts.get(`${w}|${b.day}`) ?? 0;
    if (da !== db) return da - db;
    return TT_DAYS.indexOf(a.day) - TT_DAYS.indexOf(b.day) || a.start - b.start;
  };

  const cellFor = (g: GridCell, w: WeekKey, subjectId: string, staffId: string | null, roomId: string | null, part: PartKey, extra: Partial<PlacedCell> = {}): PlacedCell => ({
    divisionId,
    day: g.day,
    slot: g.slot,
    week: w,
    subjectId,
    staffId,
    roomId,
    start: g.start,
    end: g.end,
    part,
    ...extra,
  });

  /** Tries each room option; returns the cell that passes every rule, or null. */
  const fits = (g: GridCell, w: WeekKey, subjectId: string, staffId: string | null, rooms: readonly (string | null)[], part: PartKey, extra: Partial<PlacedCell> = {}, skip?: (o: PlacedCell) => boolean): PlacedCell | null => {
    for (const room of rooms.length > 0 ? rooms : [null]) {
      const cand = cellFor(g, w, subjectId, staffId, room, part, extra);
      if (placementProblems(cand, book, ctx, skip).length === 0) return cand;
    }
    return null;
  };

  const commit = (cell: PlacedCell): void => {
    book.add(cell);
    placed.push(cell);
    bump(cell.week, cell.day, cell.subjectId);
  };

  const sortedNeeds = [...needs].sort((a, b) => Number(!!b.block) - Number(!!a.block) || Number(!!b.double) - Number(!!a.double) || b.remaining - a.remaining);

  for (const w of weeks) {
    for (const need of sortedNeeds) {
      let left = need.remaining;
      const free = (): GridCell[] => grid.filter((g) => !used.has(key(g, w))).sort(order(w, need.subjectId));
      while (left > 0) {
        let done = false;
        if (need.block) {
          const members = need.block.members;
          for (const g of free()) {
            const cells: PlacedCell[] = [];
            let ok = true;
            for (const m of members) {
              // the other subjects of the block are not "the cell being replaced": only an old cell of this slot is
              const old = (o: PlacedCell): boolean => o.divisionId === divisionId && o.day === g.day && o.slot === g.slot && weeksOverlap(o.week, w) && !cells.includes(o);
              const cell = fits(g, w, m.subjectId, m.staffId, m.rooms, m.part, { blockId: need.block.blockId }, old);
              if (!cell) {
                ok = false;
                break;
              }
              // later members see the earlier ones, so two subjects of a block cannot share a teacher or room
              book.add(cell);
              cells.push(cell);
            }
            for (const c of cells) book.remove(c);
            if (!ok) continue;
            for (const c of cells) commit(c);
            used.add(key(g, w));
            left -= 1;
            done = true;
            break;
          }
        } else {
          if (need.double && left >= 2) {
            for (const g of free()) {
              const next = grid.find((n) => n.day === g.day && n.start === g.end && !used.has(key(n, w)));
              if (!next) continue;
              const first = fits(g, w, need.subjectId, need.staffId, need.rooms, need.part, { double: true });
              if (!first) continue;
              book.add(first);
              const second = fits(next, w, need.subjectId, need.staffId, need.rooms, need.part, { double: true });
              book.remove(first);
              if (!second) continue;
              commit(first);
              commit(second);
              used.add(key(g, w));
              used.add(key(next, w));
              left -= 2;
              done = true;
              break;
            }
          }
          if (!done) {
            for (const g of free()) {
              const cell = fits(g, w, need.subjectId, need.staffId, need.rooms, need.part);
              if (!cell) continue;
              commit(cell);
              used.add(key(g, w));
              left -= 1;
              done = true;
              break;
            }
          }
        }
        if (!done) break;
      }
      if (left > 0) missed.set(need.subjectId, (missed.get(need.subjectId) ?? 0) + left);
    }
  }
  return { placed, missed: [...missed].map(([subjectId, count]) => ({ subjectId, count })) };
}

/* ---------- labels ---------- */

/** "7-A", "11-A (Science PCM)" is built by the caller; this gives the class number part. */
export const classNumberLabel = (key: ClassKey): string => (isPrePrimary(key) ? CLASS_LABELS[key] : key);

/** "Primary · Mon-Fri" style day text: "Mon-Fri", "Sat", "Mon, Wed". */
export function daysText(days: readonly TtDay[]): string {
  const sorted = TT_DAYS.filter((d) => days.includes(d));
  if (sorted.length === 0) return '';
  const first = TT_DAYS.indexOf(sorted[0] as TtDay);
  const last = TT_DAYS.indexOf(sorted[sorted.length - 1] as TtDay);
  if (sorted.length > 2 && last - first + 1 === sorted.length) return `${sorted[0]}-${sorted[sorted.length - 1]}`;
  return sorted.join(', ');
}
