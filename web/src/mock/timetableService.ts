import { addDaysIso, dayKindOf, weekDayName } from '@/domain/academic';
import { streamLabel } from '@/domain/boardPack';
import { CLASS_LABELS, classIndex, isPrePrimary } from '@/domain/school';
import {
  autoFill,
  CellBook,
  classGroupOf,
  DEFAULT_RULES,
  isTeachingSlot,
  labelSlots,
  LIMIT_STARTERS,
  plainWeekOf,
  scheduleFor,
  SHARED_ROOM_DIVISIONS,
  standardSchedules,
  SUBJECT_ROOM_TYPE,
  toMinutes,
  TT_DAYS,
  type CheckContext,
  type ClassGroup,
  type FillNeed,
  type GridCell,
  type PlacedCell,
  type Slot,
  type TtDay,
  type WeekKey,
} from '@/domain/timetable';
import { id } from '@/lib/ids';
import type {
  AcademicYearRecord,
  AllocPart,
  BellScheduleRecord,
  ClassRecord,
  ClassTeacherRecord,
  ClassTeacherRole,
  DivisionRecord,
  MockDb,
  SchoolRecord,
  StaffRecord,
  SubjectAllocationRecord,
  TimetableEntryRecord,
  TimetableRulesRecord,
  TimetableVersionRecord,
} from './db';

/**
 * Flow 7 rules that touch several tables: who teaches what, which bell schedule is in force, the cells of a
 * timetable and the checks around them. Used by the seed and by the handlers, so a school built in the demo
 * and one built by hand behave the same. Nothing here validates input or throws for the user: the handlers do.
 */

/* ---------- dates, years, rules ---------- */

/** The date allocation is read for: today, held inside the year. */
export const asOfDate = (year: Pick<AcademicYearRecord, 'start' | 'end'>, today: string): string => (today < year.start ? year.start : today > year.end ? year.end : today);

/** Rules and weekly limits of a school. A school with none saved gets the starter values (not stored until saved). */
export function rulesOf(db: MockDb, schoolId: string): TimetableRulesRecord {
  return db.timetableRules.find((r) => r.schoolId === schoolId) ?? { schoolId, rules: { ...DEFAULT_RULES, alternate: { ...DEFAULT_RULES.alternate } }, designationLimits: {} };
}

export const personName = (db: MockDb, staff: StaffRecord): string => db.people.find((p) => p.id === staff.personId)?.name ?? staff.id;

/** The starter weekly limit of a designation: the listed one, else the school's general limit (Timetable rules). */
export function starterLimit(db: MockDb, schoolId: string, designationName: string): number {
  return LIMIT_STARTERS.find((l) => l.name === designationName)?.limit ?? rulesOf(db, schoolId).rules.maxPerWeek;
}

export function limitOf(db: MockDb, staff: StaffRecord): number {
  const d = db.designations.find((x) => x.id === staff.designationId);
  return staff.weeklyPeriodLimit ?? rulesOf(db, staff.schoolId).designationLimits[staff.designationId] ?? starterLimit(db, staff.schoolId, d?.name ?? '');
}

export const isTeaching = (db: MockDb, staff: StaffRecord): boolean => !!db.designations.find((d) => d.id === staff.designationId)?.teaching;

/** Teaching staff of a school who can be given classes: Active only. */
export const teachersOf = (db: MockDb, schoolId: string): StaffRecord[] => db.staff.filter((s) => s.schoolId === schoolId && s.status === 'active' && isTeaching(db, s));

/* ---------- divisions and what they need ---------- */

export interface DivInfo {
  division: DivisionRecord;
  cls: ClassRecord;
  /** "7-A". */
  label: string;
  /** "Science (PCM)" for a stream division, else "". */
  streamName: string;
  /** Pre-primary: class teacher only, no period timetable. */
  pre: boolean;
}

/** "Class 7", "Nursery". */
export const classText = (cls: Pick<ClassRecord, 'key'>): string => (/^\d+$/.test(cls.key) ? `Class ${cls.key}` : CLASS_LABELS[cls.key]);

export const divisionLabel = (cls: ClassRecord, name: string): string => `${/^\d+$/.test(cls.key) ? cls.key : CLASS_LABELS[cls.key]}-${name}`;

export function divisionsOf(db: MockDb, yearId: string): DivInfo[] {
  const out: DivInfo[] = [];
  for (const division of db.divisions.filter((d) => d.yearId === yearId)) {
    const cls = db.classes.find((c) => c.id === division.classId);
    if (!cls) continue;
    out.push({ division, cls, label: divisionLabel(cls, division.name), streamName: division.stream ? streamLabel(cls.board, division.stream) : '', pre: isPrePrimary(cls.key) });
  }
  return out.sort((a, b) => classIndex(a.cls.key) - classIndex(b.cls.key) || a.cls.board.localeCompare(b.cls.board) || a.division.name.localeCompare(b.division.name));
}

export interface Requirement {
  subjectId: string;
  /** Periods per week of the division in this subject (the division's own override, else the class's). */
  periods: number;
  /** Set when the subject belongs to an elective group: the group places it as a block. */
  electiveGroupId?: string;
}

/** The subjects a division is taught, with periods per week. Pre-primary has none: class teacher only. */
export function requirementsOf(db: MockDb, d: DivisionRecord): Requirement[] {
  const cls = db.classes.find((c) => c.id === d.classId);
  if (!cls || isPrePrimary(cls.key)) return [];
  const stream = d.stream ?? '';
  const out: Requirement[] = [];
  for (const cs of db.classSubjects.filter((x) => x.classId === d.classId && x.stream === stream)) {
    const own = db.divisionOverrides.find((o) => o.divisionId === d.id && o.subjectId === cs.subjectId);
    const periods = own?.periods ?? cs.periods;
    if (periods > 0) out.push({ subjectId: cs.subjectId, periods });
  }
  for (const g of db.electiveGroups.filter((x) => x.classId === d.classId && x.stream === stream)) {
    for (const subjectId of g.subjectIds) out.push({ subjectId, periods: g.periods, electiveGroupId: g.id });
  }
  return out;
}

/* ---------- allocation ---------- */

export const PARTS: readonly AllocPart[] = ['whole', 'theory', 'practical'];
export const PART_LABELS: Record<AllocPart, string> = { whole: 'Whole', theory: 'Theory', practical: 'Practical' };

const isOn = (r: { from: string; to?: string }, date: string): boolean => r.from <= date && (!r.to || r.to >= date);

export interface AllocState {
  date: string;
  /** Rows in force on the date. */
  subject: Map<string, SubjectAllocationRecord[]>;
  /** Rows that start after the date. */
  future: Map<string, SubjectAllocationRecord[]>;
  classTeacher: Map<string, { class?: ClassTeacherRecord; co?: ClassTeacherRecord }>;
  futureClassTeacher: Map<string, ClassTeacherRecord[]>;
  /** `${divisionId}|${subjectId}` to periods per week. */
  periods: Map<string, number>;
}

export const subjectKey = (divisionId: string, subjectId: string): string => `${divisionId}|${subjectId}`;

export function allocationAt(db: MockDb, yearId: string, date: string): AllocState {
  const state: AllocState = { date, subject: new Map(), future: new Map(), classTeacher: new Map(), futureClassTeacher: new Map(), periods: new Map() };
  for (const r of db.subjectAllocations) {
    if (r.yearId !== yearId) continue;
    const key = subjectKey(r.divisionId, r.subjectId);
    if (isOn(r, date)) state.subject.set(key, [...(state.subject.get(key) ?? []), r]);
    else if (r.from > date) state.future.set(key, [...(state.future.get(key) ?? []), r]);
  }
  for (const r of db.classTeachers) {
    if (r.yearId !== yearId) continue;
    if (isOn(r, date)) {
      const cur = state.classTeacher.get(r.divisionId) ?? {};
      cur[r.role] = r;
      state.classTeacher.set(r.divisionId, cur);
    } else if (r.from > date) {
      state.futureClassTeacher.set(r.divisionId, [...(state.futureClassTeacher.get(r.divisionId) ?? []), r]);
    }
  }
  for (const d of db.divisions.filter((x) => x.yearId === yearId)) {
    for (const req of requirementsOf(db, d)) state.periods.set(subjectKey(d.id, req.subjectId), req.periods);
  }
  return state;
}

/** One teacher per part of the subject in force on the state's date. A whole subject has one row; a split one has theory and practical. */
export function partsOf(state: AllocState, divisionId: string, subjectId: string): { part: AllocPart; periods: number; staffId: string | null }[] {
  const key = subjectKey(divisionId, subjectId);
  const total = state.periods.get(key) ?? 0;
  const rows = state.subject.get(key) ?? [];
  const split = rows.filter((r) => r.part !== 'whole');
  if (split.length > 0) {
    return (['theory', 'practical'] as const).map((part) => {
      const r = split.find((x) => x.part === part);
      return { part, periods: r?.periods ?? 0, staffId: r?.staffId ?? null };
    });
  }
  const whole = rows.find((r) => r.part === 'whole');
  return [{ part: 'whole', periods: total, staffId: whole?.staffId ?? null }];
}

export function teacherFor(state: AllocState, divisionId: string, subjectId: string, part: AllocPart): string | null {
  return partsOf(state, divisionId, subjectId).find((p) => p.part === part)?.staffId ?? null;
}

/** Periods a teacher teaches in a week on the state's date. */
export function loadOf(state: AllocState, staffId: string): number {
  let sum = 0;
  for (const [key, rows] of state.subject) {
    for (const r of rows) {
      if (r.staffId !== staffId) continue;
      sum += r.part === 'whole' ? (state.periods.get(key) ?? 0) : r.periods;
    }
  }
  return sum;
}

/** `${divisionId}|${subjectId}` of every subject-division of a year that needs a teacher and has none. */
export function missingSubjects(db: MockDb, state: AllocState, divisions: readonly DivInfo[]): { divisionId: string; subjectId: string; part: AllocPart }[] {
  const out: { divisionId: string; subjectId: string; part: AllocPart }[] = [];
  for (const d of divisions) {
    for (const req of requirementsOf(db, d.division)) {
      for (const p of partsOf(state, d.division.id, req.subjectId)) if (!p.staffId) out.push({ divisionId: d.division.id, subjectId: req.subjectId, part: p.part });
    }
  }
  return out;
}

export interface RowChange {
  year: Pick<AcademicYearRecord, 'start' | 'end' | 'status' | 'reopen'>;
  /** The day the change starts. Ignored while the year has not started (the allocation is simply saved). */
  effective: string;
  by: string;
  reason?: string;
  now: number;
  today: string;
}

/** An Upcoming year keeps no history: the allocation is simply replaced (BR-09-06). */
export const keepsNoHistory = (year: Pick<AcademicYearRecord, 'status'>, today: string, start: string): boolean => year.status === 'upcoming' || today < start;

function replaceRows<T extends { id: string; from: string; to?: string }>(list: T[], current: readonly T[], direct: boolean, effective: string): void {
  for (const row of current) {
    if (direct || row.from >= effective) list.splice(list.indexOf(row), 1);
    else if (!row.to || row.to >= effective) row.to = addDaysIso(effective, -1);
  }
}

/** Gives a subject part to a teacher (or takes it away with null). */
export function setSubjectTeacher(db: MockDb, c: RowChange, yearId: string, divisionId: string, subjectId: string, part: AllocPart, staffId: string | null, periods = 0): void {
  const direct = keepsNoHistory(c.year, c.today, c.year.start);
  const start = direct ? c.year.start : c.effective;
  const current = db.subjectAllocations.filter((r) => r.yearId === yearId && r.divisionId === divisionId && r.subjectId === subjectId && r.part === part);
  replaceRows(db.subjectAllocations, current, direct, start);
  if (!staffId) return;
  const row: SubjectAllocationRecord = { id: id('alo'), yearId, divisionId, subjectId, part, periods: part === 'whole' ? 0 : periods, staffId, from: start, by: c.by, at: c.now };
  if (c.reason) row.reason = c.reason;
  db.subjectAllocations.push(row);
}

/** Splits a subject into theory and practical (or back to one teacher with `parts` null). */
export function splitSubject(db: MockDb, c: RowChange, yearId: string, divisionId: string, subjectId: string, parts: { part: 'theory' | 'practical'; periods: number; staffId: string }[] | null): void {
  const direct = keepsNoHistory(c.year, c.today, c.year.start);
  const start = direct ? c.year.start : c.effective;
  const current = db.subjectAllocations.filter((r) => r.yearId === yearId && r.divisionId === divisionId && r.subjectId === subjectId);
  const keepTeacher = current.find((r) => r.part === 'theory' && isOn(r, c.today))?.staffId ?? current.find((r) => r.part === 'whole' && isOn(r, c.today))?.staffId ?? null;
  const wholeBefore = current.find((r) => r.part === 'whole' && isOn(r, c.today))?.staffId ?? null;
  replaceRows(db.subjectAllocations, current, direct, start);
  if (parts) {
    for (const p of parts) {
      const row: SubjectAllocationRecord = { id: id('alo'), yearId, divisionId, subjectId, part: p.part, periods: p.periods, staffId: p.staffId, from: start, by: c.by, at: c.now };
      if (c.reason) row.reason = c.reason;
      db.subjectAllocations.push(row);
    }
  } else if (keepTeacher ?? wholeBefore) {
    const row: SubjectAllocationRecord = { id: id('alo'), yearId, divisionId, subjectId, part: 'whole', periods: 0, staffId: (keepTeacher ?? wholeBefore) as string, from: start, by: c.by, at: c.now };
    if (c.reason) row.reason = c.reason;
    db.subjectAllocations.push(row);
  }
}

export function setClassTeacher(db: MockDb, c: RowChange, yearId: string, divisionId: string, role: ClassTeacherRole, staffId: string | null): void {
  const direct = keepsNoHistory(c.year, c.today, c.year.start);
  const start = direct ? c.year.start : c.effective;
  const current = db.classTeachers.filter((r) => r.yearId === yearId && r.divisionId === divisionId && r.role === role);
  replaceRows(db.classTeachers, current, direct, start);
  if (staffId) {
    const row: ClassTeacherRecord = { id: id('cte'), yearId, divisionId, staffId, role, from: start, by: c.by, at: c.now };
    if (c.reason) row.reason = c.reason;
    db.classTeachers.push(row);
  }
  syncClassTeacher(db, yearId, divisionId, c.today, c.year);
}

/** Keeps the class teacher shown on Classes and divisions (flow 6) in line with the allocation rows. */
export function syncClassTeacher(db: MockDb, yearId: string, divisionId: string, today: string, year: Pick<AcademicYearRecord, 'start' | 'end'>): void {
  const d = db.divisions.find((x) => x.id === divisionId);
  if (!d) return;
  const date = asOfDate(year, today);
  const row = db.classTeachers.find((r) => r.yearId === yearId && r.divisionId === divisionId && r.role === 'class' && isOn(r, date));
  if (row) d.classTeacherId = row.staffId;
  else delete d.classTeacherId;
}

/** Draft cells follow the allocation: the teacher of a placed subject is whoever the allocation names for the date the draft will start. */
export function refreshDraftTeachers(db: MockDb, year: AcademicYearRecord, divisionId: string, effective: string, today: string): void {
  const draft = draftOf(db, divisionId);
  if (!draft) return;
  const state = allocationAt(db, year.id, asOfDate(year, effective > today ? effective : today));
  for (const e of entriesOf(db, draft.id)) e.staffId = teacherFor(state, divisionId, e.subjectId, e.part);
}

export interface FillAllocationOutcome {
  assigned: number;
  left: number;
  noTeacher: string[];
}

/**
 * Gives every empty seat of the given divisions to the teacher who can teach the subject and has the most room left
 * (share of the weekly limit used). A seat nobody can take stays empty and is counted.
 */
export function fillAllocation(db: MockDb, c: RowChange, school: Pick<SchoolRecord, 'id'>, year: AcademicYearRecord, infos: readonly DivInfo[], date: string, canTake: (teacher: StaffRecord, info: DivInfo) => boolean = () => true): FillAllocationOutcome {
  const teachers = teachersOf(db, school.id);
  const out: FillAllocationOutcome = { assigned: 0, left: 0, noTeacher: [] };
  const names = new Set<string>();
  for (const info of infos) {
    for (const req of requirementsOf(db, info.division)) {
      for (const part of partsOf(allocationAt(db, year.id, date), info.division.id, req.subjectId)) {
        if (part.staffId) continue;
        const state = allocationAt(db, year.id, date);
        const pick = teachers
          .filter((t) => t.subjectIds?.includes(req.subjectId) && canTake(t, info) && loadOf(state, t.id) + part.periods <= limitOf(db, t))
          .sort((p, q) => loadOf(state, p.id) / limitOf(db, p) - loadOf(state, q.id) / limitOf(db, q) || p.id.localeCompare(q.id))[0];
        if (!pick) {
          out.left++;
          names.add(db.subjects.find((x) => x.id === req.subjectId)?.name ?? req.subjectId);
          continue;
        }
        setSubjectTeacher(db, c, year.id, info.division.id, req.subjectId, part.part, pick.id, part.part === 'whole' ? 0 : part.periods);
        out.assigned++;
      }
    }
  }
  out.noTeacher = [...names].sort();
  return out;
}

/** Subjects a teacher can teach is only a filter on the list; a person with no subjects set matches nothing. */
export const canTeach = (staff: StaffRecord, subjectId: string): boolean => !!staff.subjectIds?.includes(subjectId);

/* ---------- bell schedules ---------- */

export const schedulesOf = (db: MockDb, yearId: string): BellScheduleRecord[] =>
  db.bellSchedules.filter((s) => s.yearId === yearId).sort((a, b) => a.name.localeCompare(b.name) || a.validFrom.localeCompare(b.validFrom));

export const slotsOf = (s: Pick<BellScheduleRecord, 'slots'>): Slot[] => labelSlots(s.slots);

/** Creates the standard schedules of a school's year. Returns what was added. */
export function createStandardSchedules(db: MockDb, school: Pick<SchoolRecord, 'id'>, year: Pick<AcademicYearRecord, 'id' | 'start' | 'end'>, by: string): BellScheduleRecord[] {
  const made: BellScheduleRecord[] = [];
  for (const s of standardSchedules()) {
    const rec: BellScheduleRecord = { id: id('bel'), schoolId: school.id, yearId: year.id, name: s.name, appliesTo: s.appliesTo, days: s.days, validFrom: year.start, slots: s.slots, createdBy: by };
    db.bellSchedules.push(rec);
    made.push(rec);
  }
  return made;
}

/* ---------- the weekly layout ---------- */

export interface LayoutDay {
  day: TtDay;
  /** A working day of the year (Sunday never is, a Saturday follows the Saturday rule). */
  working: boolean;
  schedule: BellScheduleRecord | null;
  slots: Slot[];
}

export interface LayoutRow {
  label: string;
  type: Slot['type'];
  teaching: boolean;
  start: string;
  end: string;
}

export interface Layout {
  days: LayoutDay[];
  rows: LayoutRow[];
}

const dateOfWeekday = (date: string, day: TtDay): string => {
  const names: TtDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const i = names.indexOf(weekDayName(date) as TtDay);
  return addDaysIso(date, names.indexOf(day) - (i < 0 ? 6 : i));
};

/** Does the year work on this weekday (Mon to Fri by its working days, Saturday by its rule)? */
export const isWorkingWeekday = (year: Pick<AcademicYearRecord, 'workingDays' | 'saturdayRule'>, day: TtDay): boolean =>
  day === 'Sat' ? year.saturdayRule !== 'all_off' : year.workingDays.includes(day);

/** The days and slots of a class group on a date: the schedule valid on that date, per weekday. */
export function layoutFor(db: MockDb, year: AcademicYearRecord, group: ClassGroup, date: string): Layout {
  const all = schedulesOf(db, year.id);
  const days: LayoutDay[] = TT_DAYS.map((day) => {
    const schedule = scheduleFor(all, group, day, date);
    return { day, working: isWorkingWeekday(year, day), schedule, slots: schedule ? slotsOf(schedule) : [] };
  });
  const rows = new Map<string, LayoutRow & { first: number }>();
  const ref = days.find((d) => d.day !== 'Sat' && d.schedule) ?? days.find((d) => d.schedule);
  for (const slot of ref?.slots ?? []) rows.set(slot.label, { label: slot.label, type: slot.type, teaching: isTeachingSlot(slot.type), start: slot.start, end: slot.end, first: toMinutes(slot.start) });
  for (const d of days) {
    for (const slot of d.slots) {
      if (isTeachingSlot(slot.type) && !rows.has(slot.label)) rows.set(slot.label, { label: slot.label, type: slot.type, teaching: true, start: slot.start, end: slot.end, first: toMinutes(slot.start) });
    }
  }
  return { days, rows: [...rows.values()].sort((a, b) => a.first - b.first).map(({ first: _first, ...r }) => r) };
}

/** Minutes of a teaching slot on a day, or null when the schedule in force has no such slot. */
export function slotTime(layout: Layout, day: TtDay, label: string): { start: number; end: number } | null {
  const slot = layout.days.find((d) => d.day === day)?.slots.find((s) => s.label === label && isTeachingSlot(s.type));
  return slot ? { start: toMinutes(slot.start), end: toMinutes(slot.end) } : null;
}

/** Cells a division can be given: every teaching slot of every working weekday. */
export function gridCells(layout: Layout): GridCell[] {
  const out: GridCell[] = [];
  for (const d of layout.days) {
    if (!d.working) continue;
    for (const s of d.slots) if (isTeachingSlot(s.type)) out.push({ day: d.day, slot: s.label, start: toMinutes(s.start), end: toMinutes(s.end) });
  }
  return out;
}

/** Weekdays that the year works on but that no schedule covers for the group. */
export const uncoveredDays = (layout: Layout): TtDay[] => layout.days.filter((d) => d.working && !d.schedule).map((d) => d.day);

/* ---------- versions and cells ---------- */

export const versionsOf = (db: MockDb, divisionId: string): TimetableVersionRecord[] => db.timetableVersions.filter((v) => v.divisionId === divisionId);
export const draftOf = (db: MockDb, divisionId: string): TimetableVersionRecord | undefined => db.timetableVersions.find((v) => v.divisionId === divisionId && v.status === 'draft');
export const publishedOf = (db: MockDb, divisionId: string): TimetableVersionRecord[] =>
  db.timetableVersions.filter((v) => v.divisionId === divisionId && v.status === 'published').sort((a, b) => (a.version ?? 0) - (b.version ?? 0));

/** The published version teachers see on a date: the latest one that started on or before it. */
export function inForceVersion(db: MockDb, divisionId: string, date: string): TimetableVersionRecord | undefined {
  return publishedOf(db, divisionId)
    .filter((v) => (v.effectiveFrom ?? '') <= date)
    .sort((a, b) => (a.effectiveFrom ?? '').localeCompare(b.effectiveFrom ?? '') || (a.version ?? 0) - (b.version ?? 0))
    .pop();
}

/** What the builder shows and the checks use: the draft if there is one, else the version in force, else the latest published. */
export function workingVersion(db: MockDb, divisionId: string, date: string): TimetableVersionRecord | undefined {
  return draftOf(db, divisionId) ?? inForceVersion(db, divisionId, date) ?? publishedOf(db, divisionId).pop();
}

export const entriesOf = (db: MockDb, versionId: string): TimetableEntryRecord[] => db.timetableEntries.filter((e) => e.versionId === versionId);

/** Draft for a division: the existing one, or a copy of what is shown now (the version in force or the latest). */
export function ensureDraft(db: MockDb, schoolId: string, year: Pick<AcademicYearRecord, 'id'>, divisionId: string, date: string, now: number): TimetableVersionRecord {
  const existing = draftOf(db, divisionId);
  if (existing) return existing;
  const base = inForceVersion(db, divisionId, date) ?? publishedOf(db, divisionId).pop();
  const draft: TimetableVersionRecord = { id: id('ttv'), schoolId, yearId: year.id, divisionId, status: 'draft', createdAt: now };
  db.timetableVersions.push(draft);
  if (base) for (const e of entriesOf(db, base.id)) db.timetableEntries.push({ ...e, id: id('tte'), versionId: draft.id });
  return draft;
}

export const placedWeek = (week: WeekKey): WeekKey => week;

export function cellsOf(entries: readonly TimetableEntryRecord[], divisionId: string, layout: Layout): PlacedCell[] {
  const out: PlacedCell[] = [];
  for (const e of entries) {
    const t = slotTime(layout, e.day, e.slot);
    if (!t) continue;
    const cell: PlacedCell = { divisionId, day: e.day, slot: e.slot, week: e.week, subjectId: e.subjectId, staffId: e.staffId, roomId: e.roomId, start: t.start, end: t.end, part: e.part };
    if (e.blockId) cell.blockId = e.blockId;
    if (e.double) cell.double = true;
    out.push(cell);
  }
  return out;
}

/** The academic year of a school that a date falls in (a year that is not Closed first). */
export function yearAt(db: MockDb, schoolId: string, date: string): AcademicYearRecord | undefined {
  const years = db.academicYears.filter((y) => y.schoolId === schoolId && y.start <= date && date <= y.end);
  return years.find((y) => y.status === 'current') ?? years.find((y) => y.status === 'upcoming') ?? years[0];
}

/** Every placed cell of a school's year, read for a date. Divisions in `leave` are left out. */
export function schoolCells(db: MockDb, year: AcademicYearRecord, date: string, leave?: ReadonlySet<string>): PlacedCell[] {
  const layouts = new Map<ClassGroup, Layout>();
  const out: PlacedCell[] = [];
  for (const info of divisionsOf(db, year.id)) {
    if (info.pre || leave?.has(info.division.id)) continue;
    const group = classGroupOf(info.cls.key);
    if (!group) continue;
    let layout = layouts.get(group);
    if (!layout) {
      layout = layoutFor(db, year, group, date);
      layouts.set(group, layout);
    }
    const v = workingVersion(db, info.division.id, date);
    if (v) out.push(...cellsOf(entriesOf(db, v.id), info.division.id, layout));
  }
  return out;
}

/* ---------- the check context ---------- */

export function checkContext(db: MockDb, school: Pick<SchoolRecord, 'id' | 'orgId'>, year: AcademicYearRecord, date: string, alloc: AllocState): CheckContext {
  const rec = rulesOf(db, school.id);
  const divisions = new Map(divisionsOf(db, year.id).map((d) => [d.division.id, d]));
  const staffById = new Map(db.staff.map((s) => [s.id, s]));
  const roomById = new Map(db.rooms.map((r) => [r.id, r]));
  const subjectById = new Map(db.subjects.filter((s) => s.schoolId === school.id).map((s) => [s.id, s]));
  const elsewhere = new Map<string, CellBook | null>();

  const otherBook = (schoolId: string): CellBook | null => {
    if (!elsewhere.has(schoolId)) {
      const other = yearAt(db, schoolId, date);
      elsewhere.set(schoolId, other ? new CellBook(schoolCells(db, other, date)) : null);
    }
    return elsewhere.get(schoolId) ?? null;
  };

  return {
    rules: rec.rules,
    limitOf: (staffId) => {
      const s = staffById.get(staffId);
      return s ? limitOf(db, s) : rec.rules.maxPerWeek;
    },
    staffName: (staffId) => {
      const s = staffById.get(staffId);
      return s ? personName(db, s) : staffId;
    },
    divisionLabel: (divisionId) => divisions.get(divisionId)?.label ?? 'another class',
    roomName: (roomId) => roomById.get(roomId)?.name ?? 'The room',
    subjectName: (subjectId) => subjectById.get(subjectId)?.name ?? 'The subject',
    roomShare: (roomId) => {
      const t = roomById.get(roomId)?.type;
      return t === 'ground' || t === 'hall' ? SHARED_ROOM_DIVISIONS : 1;
    },
    busyElsewhere: (staffId, day, week, start, end) => {
      const me = staffById.get(staffId);
      if (!me) return null;
      for (const other of db.staff) {
        if (other.personId !== me.personId || other.id === me.id || other.schoolId === school.id || other.orgId !== school.orgId || other.status === 'left') continue;
        const book = otherBook(other.schoolId);
        const hit = book?.ofStaff(other.id).find((c) => c.day === day && (c.week === 'both' || week === 'both' || c.week === week) && c.start < end && start < c.end);
        if (hit) return db.schools.find((s) => s.id === other.schoolId)?.name ?? 'another school';
      }
      return null;
    },
    required: (divisionId, subjectId) => alloc.periods.get(subjectKey(divisionId, subjectId)) ?? 0,
  };
}

/** The room type a subject needs (brief 3h), or null for the home room of the division. */
export function roomOptions(db: MockDb, schoolId: string, subjectCode: string): string[] {
  const type = SUBJECT_ROOM_TYPE[subjectCode];
  if (!type) return [];
  return db.rooms
    .filter((r) => r.schoolId === schoolId && r.type === type && r.status === 'in_use')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((r) => r.id);
}

/* ---------- auto-fill and publishing ---------- */

export interface FillOutcome {
  placed: number;
  missed: number;
  /** Subject-parts with no teacher, so nothing could be placed for them. */
  noTeacher: number;
}

/**
 * Fills the empty periods of one division in its draft with the allocated teachers. Elective subjects go in as blocks.
 * Returns what happened; the draft is created when needed.
 */
export function fillDivision(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, info: DivInfo, date: string, today: string, now: number, onlyNew = true): FillOutcome {
  const group = classGroupOf(info.cls.key);
  if (!group || info.pre) return { placed: 0, missed: 0, noTeacher: 0 };
  const layout = layoutFor(db, year, group, date);
  const grid = gridCells(layout);
  const alloc = allocationAt(db, year.id, asOfDate(year, today));
  const ctx = checkContext(db, school, year, date, alloc);
  const draft = ensureDraft(db, school.id, year, info.division.id, date, now);
  const existing = entriesOf(db, draft.id);
  const book = new CellBook(schoolCells(db, year, date, new Set([info.division.id])));
  for (const c of cellsOf(existing, info.division.id, layout)) book.add(c);

  const rules = rulesOf(db, school.id).rules;
  const weeks: WeekKey[] = rules.alternate[group] ? ['A', 'B'] : ['both'];
  const subjects = new Map(db.subjects.filter((s) => s.schoolId === school.id).map((s) => [s.id, s]));
  const taken = new Set(existing.map((e) => `${e.day}|${e.slot}|${e.week}`));
  const placedCount = (subjectId: string, part: AllocPart, week: WeekKey): number => existing.filter((e) => e.subjectId === subjectId && e.part === part && (e.week === week || e.week === 'both')).length;

  const needs: FillNeed[] = [];
  let noTeacher = 0;
  const groups = new Map<string, { groupId: string; members: FillNeed['block'] extends infer B ? (B extends { members: infer M } ? M : never) : never }>();
  for (const req of requirementsOf(db, info.division)) {
    const subject = subjects.get(req.subjectId);
    const rooms = subject ? roomOptions(db, school.id, subject.code) : [];
    for (const p of partsOf(alloc, info.division.id, req.subjectId)) {
      if (!p.staffId) {
        noTeacher++;
        continue;
      }
      const roomList: (string | null)[] = rooms.length > 0 ? rooms : [null];
      if (req.electiveGroupId) {
        const g = groups.get(req.electiveGroupId) ?? { groupId: req.electiveGroupId, members: [] };
        g.members.push({ subjectId: req.subjectId, part: p.part, staffId: p.staffId, rooms: roomList });
        groups.set(req.electiveGroupId, g);
        continue;
      }
      const placed = weeks.length === 1 ? placedCount(req.subjectId, p.part, weeks[0] ?? 'both') : Math.max(placedCount(req.subjectId, p.part, 'A'), placedCount(req.subjectId, p.part, 'B'));
      const remaining = Math.max(0, p.periods - placed);
      if (remaining > 0) needs.push({ subjectId: req.subjectId, part: p.part, staffId: p.staffId, rooms: roomList, remaining, double: p.part === 'practical' || rooms.length > 0 });
    }
  }
  for (const g of groups.values()) {
    const eg = db.electiveGroups.find((x) => x.id === g.groupId);
    const placedBlocks = existing.filter((e) => e.blockId === g.groupId && e.subjectId === g.members[0]?.subjectId).length;
    const remaining = Math.max(0, (eg?.periods ?? 0) - placedBlocks);
    if (remaining > 0 && g.members.length > 0) needs.push({ subjectId: g.members[0]?.subjectId ?? '', part: 'whole', staffId: null, rooms: [null], remaining, block: { blockId: g.groupId, members: g.members } });
  }

  const result = autoFill(info.division.id, grid, taken, needs, weeks, book, ctx);
  for (const c of result.placed) {
    const entry: TimetableEntryRecord = { id: id('tte'), versionId: draft.id, day: c.day, slot: c.slot, week: c.week, subjectId: c.subjectId, staffId: c.staffId, roomId: c.roomId, part: c.part ?? 'whole' };
    if (c.double) entry.double = true;
    if (c.blockId) entry.blockId = c.blockId;
    db.timetableEntries.push(entry);
  }
  if (onlyNew && result.placed.length === 0 && existing.length === 0) {
    // nothing came of it: do not leave an empty draft behind
    db.timetableVersions.splice(db.timetableVersions.indexOf(draft), 1);
  }
  return { placed: result.placed.length, missed: result.missed.reduce((n, m) => n + m.count, 0), noTeacher };
}

/** Periods the division needs in a week in one week (a subject in two parts counts both). */
export const periodsNeeded = (db: MockDb, d: DivisionRecord): number => requirementsOf(db, d).reduce((n, r) => n + r.periods, 0);

/** Day label helper for dates: "Mon" ... "Sat" for a working date, null for Sunday. */
export const ttDayOf = (date: string): TtDay | null => {
  const d = weekDayName(date);
  return (TT_DAYS as readonly string[]).includes(d) ? (d as TtDay) : null;
};

export const weekOfDate = (rules: { weekAStart: string | null }, enabled: boolean, date: string): 'A' | 'B' | null => (enabled && rules.weekAStart ? plainWeekOf(date, rules.weekAStart) : null);

/** Whether a calendar date is an ordinary working day for a year's rule (used by the effective date checks). */
export const isWorkingDate = (year: Pick<AcademicYearRecord, 'workingDays' | 'saturdayRule'>, date: string): boolean => dayKindOf(date, year.workingDays, year.saturdayRule).kind === 'working';

export { dateOfWeekday };
