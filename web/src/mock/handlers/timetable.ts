import type {
  AutoFillDto,
  CellDto,
  CellIssueDto,
  DivisionTimetableDto,
  NeedDto,
  PlaceDto,
  PlaceInput,
  ProblemDto,
  PublishDto,
  RulesDto,
  RulesInput,
  TimetableListDto,
  TimetableRowDto,
  TimetableStatus,
  VersionDto,
  WeekViewCellDto,
  WeekViewDto,
} from '@/api/dto/timetable';
import { addDaysIso } from '@/domain/academic';
import { CLASS_GROUP_LABELS, classGroupOf, daysText, fromMinutes, hardProblems, isSameSlot, LIMIT_STARTERS, placementProblems, STARTER_LIMIT_NOTE, softProblems, toMinutes, TT_DAYS, weeksOverlap, CellBook, type PlacedCell, type TtDay, type WeekKey } from '@/domain/timetable';
import { formatDate } from '@/lib/format';
import { id } from '@/lib/ids';
import { placeSchema, publishSchema, rulesSchema } from '@/lib/validationTimetable';
import type { AcademicYearRecord, MockDb, SchoolRecord, TimetableEntryRecord } from '../db';
import { badRequest, HttpError } from '../http';
import { route } from '../server';
import { divisionLabelOf, personNameOf, proxiesInWeek } from '../substitutionCore';
import { logEvent } from '../services';
import {
  allocationAt,
  asOfDate,
  cellsOf,
  checkContext,
  classText,
  divisionsOf,
  draftOf,
  ensureDraft,
  entriesOf,
  fillDivision,
  inForceVersion,
  layoutFor,
  limitOf,
  partsOf,
  personName,
  publishedOf,
  requirementsOf,
  roomOptions,
  rulesOf,
  schoolCells,
  starterLimit,
  teacherFor,
  teachersOf,
  ttDayOf,
  uncoveredDays,
  versionsOf,
  workingVersion,
  type AllocState,
  type DivInfo,
  type Layout,
} from '../timetableService';
import { findDivision } from './academicClasses';
import { findYear, isEditableYear, requireChange, schoolLock, yearRef } from './academicYears';
import { canAnyClass, canClass, isRunning, requireDivisionChange, teacherRef, ttAccess, ttReason, type TtAcc } from './allocation';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 7, part 3: the timetable. One timetable per division with a draft and published versions, plus the teacher and
 * room views and the rules. Contract: docs/flows/7-allocation-bell-timetable/0-requirements.md section 14.
 */

function context(c: Caller, params: Record<string, string>): { s: SchoolRecord; y: AcademicYearRecord; a: TtAcc } {
  const s = findSchool(c, params.id);
  return { s, y: findYear(c, s, params.yid), a: ttAccess(c, s) };
}

function divisionInfo(c: Caller, s: SchoolRecord, y: AcademicYearRecord, divisionId: string | undefined): DivInfo {
  const { division } = findDivision(c, s, divisionId);
  const info = divisionsOf(c.db, y.id).find((i) => i.division.id === division.id);
  if (!info) throw new HttpError(404, 'NOT_FOUND', 'This division was not found in this year.');
  return info;
}

const problemDto = (p: { kind: string; severity: 'hard' | 'soft'; message: string }): ProblemDto => ({ kind: p.kind, severity: p.severity, message: p.message });

/* ---------- what a division needs ---------- */

interface NeedRow extends NeedDto {
  key: string;
}

function needsOf(db: MockDb, school: SchoolRecord, info: DivInfo, alloc: AllocState, entries: readonly TimetableEntryRecord[], alternate: boolean): NeedRow[] {
  const out: NeedRow[] = [];
  for (const req of requirementsOf(db, info.division)) {
    const subject = db.subjects.find((x) => x.id === req.subjectId);
    const roomIds = subject ? roomOptions(db, school.id, subject.code) : [];
    for (const p of partsOf(alloc, info.division.id, req.subjectId)) {
      const mine = entries.filter((e) => e.subjectId === req.subjectId && e.part === p.part);
      const count = (w: 'A' | 'B') => mine.filter((e) => e.week === w || e.week === 'both').length;
      const placed = alternate ? Math.max(count('A'), count('B')) : mine.length;
      out.push({
        key: `${req.subjectId}|${p.part}`,
        subjectId: req.subjectId,
        name: subject?.name ?? req.subjectId,
        code: subject?.code ?? '',
        part: p.part,
        periods: p.periods,
        placed,
        staff: teacherRef(db, p.staffId),
        electiveGroupId: req.electiveGroupId ?? null,
        needsRoom: roomIds.length > 0 ? (db.rooms.find((r) => r.id === roomIds[0])?.type ?? null) : null,
        rooms: roomIds.map((rid) => ({ id: rid, name: db.rooms.find((r) => r.id === rid)?.name ?? rid })),
      });
    }
  }
  return out;
}

/** The reason this division cannot get a timetable yet, or null. */
function lockReasonOf(db: MockDb, info: DivInfo, layout: Layout | null, alloc: AllocState): string | null {
  if (info.pre) return 'Pre-primary has a class teacher only. It has no period timetable.';
  if (!layout) return null;
  const reqs = requirementsOf(db, info.division);
  if (reqs.length === 0) return `${info.label} has no subjects with periods. Set them in Subjects and periods first.`;
  const gaps = uncoveredDays(layout);
  if (gaps.length > 0) return `There is no bell schedule for ${daysText(gaps)} for ${CLASS_GROUP_LABELS[classGroupOf(info.cls.key) ?? 'upper']}. Add one in Bell schedules.`;
  let missing = 0;
  for (const r of reqs) for (const p of partsOf(alloc, info.division.id, r.subjectId)) if (!p.staffId) missing++;
  if (missing > 0) return `${missing} ${missing === 1 ? 'subject' : 'subjects'} of ${info.label} ${missing === 1 ? 'has' : 'have'} no teacher yet. Finish Teacher allocation first.`;
  return null;
}

interface State {
  status: TimetableStatus;
  lockReason: string | null;
  required: number;
  placed: number;
  extra: number;
  complete: boolean;
  teacherChanges: number;
  version: number | null;
  effectiveFrom: string | null;
}

function stateOf(c: Caller, s: SchoolRecord, y: AcademicYearRecord, info: DivInfo, date: string, alloc: AllocState, layouts: Map<string, Layout>): State {
  const db = c.db;
  const group = classGroupOf(info.cls.key);
  const empty: State = { status: 'locked', lockReason: lockReasonOf(db, info, null, alloc), required: 0, placed: 0, extra: 0, complete: false, teacherChanges: 0, version: null, effectiveFrom: null };
  if (!group || info.pre) return empty;
  let layout = layouts.get(group);
  if (!layout) {
    layout = layoutFor(db, y, group, date);
    layouts.set(group, layout);
  }
  const working = workingVersion(db, info.division.id, date);
  const entries = working ? entriesOf(db, working.id) : [];
  const rules = rulesOf(db, s.id).rules;
  const needs = needsOf(db, s, info, alloc, entries, rules.alternate[group]);
  const required = needs.reduce((n, x) => n + x.periods, 0);
  const placed = needs.reduce((n, x) => n + Math.min(x.placed, x.periods), 0);
  const extra = needs.reduce((n, x) => n + Math.max(0, x.placed - x.periods), 0);
  const lockReason = lockReasonOf(db, info, layout, alloc);
  const teacherChanges = working && working.status === 'published' ? entries.filter((e) => e.staffId !== teacherFor(alloc, info.division.id, e.subjectId, e.part)).length : 0;
  const published = publishedOf(db, info.division.id);
  const draft = draftOf(db, info.division.id);
  const inForce = inForceVersion(db, info.division.id, date) ?? published[published.length - 1];
  let status: TimetableStatus;
  if (!draft && published.length === 0) status = lockReason ? 'locked' : 'empty';
  else if (published.length === 0) status = 'draft';
  else status = draft || teacherChanges > 0 ? 'changes' : 'published';
  return { status, lockReason, required, placed, extra, complete: required > 0 && placed === required && extra === 0, teacherChanges, version: inForce?.version ?? null, effectiveFrom: inForce?.effectiveFrom ?? null };
}

/* ---------- list ---------- */

function listDto(c: Caller, s: SchoolRecord, y: AcademicYearRecord, a: TtAcc): TimetableListDto {
  const date = asOfDate(y, c.today);
  const alloc = allocationAt(c.db, y.id, date);
  const layouts = new Map<string, Layout>();
  const open = !schoolLock(c, s) && isEditableYear(y);
  const rows: TimetableRowDto[] = divisionsOf(c.db, y.id).map((info) => {
    const st = stateOf(c, s, y, info, date, alloc, layouts);
    return {
      divisionId: info.division.id,
      label: info.label,
      classKey: info.cls.key,
      className: classText(info.cls),
      stream: info.streamName,
      pre: info.pre,
      status: st.status,
      lockReason: st.lockReason,
      required: st.required,
      placed: st.placed,
      version: st.version,
      effectiveFrom: st.effectiveFrom,
      editable: open && canClass(a, info.cls.key),
    };
  });
  return {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(y),
    rows,
    teachers: teachersOf(c.db, s.id)
      .map((t) => ({ id: t.id, name: personName(c.db, t) }))
      .sort((p, q) => p.name.localeCompare(q.name)),
    rooms: c.db.rooms
      .filter((r) => r.schoolId === s.id && r.status === 'in_use')
      .map((r) => ({ id: r.id, name: r.name }))
      .sort((p, q) => p.name.localeCompare(q.name, undefined, { numeric: true })),
    can: { change: open && canAnyClass(a) },
    readOnlyReason: ttReason(c, s, y, canAnyClass(a)),
  };
}

/** The status of every division's timetable; the setup checklist (flow 8) reads it. */
export function timetableRows(c: Caller, s: SchoolRecord, y: AcademicYearRecord): TimetableRowDto[] {
  return listDto(c, s, y, ttAccess(c, s)).rows;
}

route('GET', '/schools/:id/years/:yid/timetable', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  return listDto(c, s, y, a);
});

/* ---------- one division ---------- */

function issuesOf(c: Caller, s: SchoolRecord, y: AcademicYearRecord, info: DivInfo, date: string, alloc: AllocState, cells: readonly PlacedCell[]): CellIssueDto[] {
  const book = new CellBook(schoolCells(c.db, y, date, new Set([info.division.id])));
  for (const cell of cells) book.add(cell);
  const ctx = checkContext(c.db, s, y, date, alloc);
  const out: CellIssueDto[] = [];
  for (const cell of cells) {
    if (!cell.staffId) {
      out.push({ day: cell.day, slot: cell.slot, kind: 'no_teacher', severity: 'hard', message: `${ctx.subjectName(cell.subjectId)} has no teacher now. Allocate one in Teacher allocation.` });
      continue;
    }
    for (const p of hardProblems(placementProblems(cell, book, ctx))) out.push({ day: cell.day, slot: cell.slot, ...problemDto(p) });
  }
  return out;
}

/** The dates a new version of a division can start on: not before today (unless back-dating is allowed), after the last version. */
function publishWindow(c: Caller, a: TtAcc, y: AcademicYearRecord, divisionId: string): DivisionTimetableDto['publishFrom'] {
  let min = isRunning(y, c.today) && !a.backdate ? c.today : y.start;
  const last = publishedOf(c.db, divisionId).pop();
  if (last?.effectiveFrom && addDaysIso(last.effectiveFrom, 1) > min) min = addDaysIso(last.effectiveFrom, 1);
  const suggested = c.today < min ? min : c.today > y.end ? y.end : c.today;
  return { min, max: y.end, suggested };
}

function divisionDto(c: Caller, s: SchoolRecord, y: AcademicYearRecord, a: TtAcc, info: DivInfo): DivisionTimetableDto {
  const db = c.db;
  const date = asOfDate(y, c.today);
  const alloc = allocationAt(db, y.id, date);
  const group = classGroupOf(info.cls.key);
  const base = { schoolId: s.id, year: yearRef(y), division: { id: info.division.id, label: info.label, className: classText(info.cls), stream: info.streamName, pre: info.pre } };
  const canBase = !schoolLock(c, s) && isEditableYear(y) && canClass(a, info.cls.key);
  if (!group || info.pre) {
    const st = stateOf(c, s, y, info, date, alloc, new Map());
    return { ...base, status: st.status, lockReason: st.lockReason, complete: false, rows: [], days: [], cells: [], needs: [], alternate: false, weeks: ['both'], versions: [], teacherChanges: 0, issues: [], missingPeriods: 0, extraPeriods: 0, can: { edit: false, publish: false }, publishFrom: publishWindow(c, a, y, info.division.id), readOnlyReason: st.lockReason };
  }
  const layout = layoutFor(db, y, group, date);
  const st = stateOf(c, s, y, info, date, alloc, new Map([[group, layout]]));
  const rules = rulesOf(db, s.id).rules;
  const alternate = rules.alternate[group];
  const working = workingVersion(db, info.division.id, date);
  const entries = working ? entriesOf(db, working.id) : [];
  const needs = needsOf(db, s, info, alloc, entries, alternate);
  const subjects = new Map(db.subjects.filter((x) => x.schoolId === s.id).map((x) => [x.id, x]));
  const blockNames = new Map<string, string[]>();
  for (const e of entries) {
    if (!e.blockId) continue;
    const key = `${e.blockId}|${e.day}|${e.slot}|${e.week}`;
    blockNames.set(key, [...(blockNames.get(key) ?? []), subjects.get(e.subjectId)?.name ?? '']);
  }
  const cells: CellDto[] = entries.map((e) => {
    const subject = subjects.get(e.subjectId);
    const room = e.roomId ? db.rooms.find((r) => r.id === e.roomId) : undefined;
    const mine = e.blockId ? (blockNames.get(`${e.blockId}|${e.day}|${e.slot}|${e.week}`) ?? []).filter((n) => n !== (subject?.name ?? '')) : [];
    return {
      day: e.day,
      slot: e.slot,
      week: e.week,
      subjectId: e.subjectId,
      subject: subject?.name ?? e.subjectId,
      code: subject?.code ?? '',
      part: e.part,
      staff: teacherRef(db, e.staffId),
      room: room ? { id: room.id, name: room.name } : null,
      double: !!e.double,
      blockId: e.blockId ?? null,
      blockWith: mine,
      teacherChanged: !!working && working.status === 'published' && e.staffId !== teacherFor(alloc, info.division.id, e.subjectId, e.part),
    };
  });
  const issues = issuesOf(c, s, y, info, date, alloc, cellsOf(entries, info.division.id, layout));
  const noEntries = entries.length === 0;
  const canEdit = canBase && !(noEntries && st.lockReason);
  const draft = draftOf(db, info.division.id);
  const inForce = inForceVersion(db, info.division.id, date);
  const versions: VersionDto[] = versionsOf(db, info.division.id)
    .sort((p, q) => (q.version ?? 9999) - (p.version ?? 9999))
    .map((v) => ({ id: v.id, status: v.status, version: v.version ?? null, effectiveFrom: v.effectiveFrom ?? null, publishedBy: v.publishedBy ?? null, publishedAt: v.publishedAt ?? null, unplaced: v.unplaced ?? 0, inForce: v.id === inForce?.id && !draft }));
  const reason = ttReason(c, s, y, canClass(a, info.cls.key)) ?? (noEntries && st.lockReason ? st.lockReason : null);
  return {
    ...base,
    status: st.status,
    lockReason: st.lockReason,
    complete: st.complete,
    rows: layout.rows.map((r) => ({ label: r.label, teaching: r.teaching, type: r.type, start: r.start, end: r.end })),
    days: layout.days.map((d) => ({ day: d.day, working: d.working, scheduleName: d.schedule?.name ?? null, slots: d.slots.filter((x) => ['period', 'zero', 'extra'].includes(x.type)).map((x) => x.label) })),
    cells,
    needs: needs.map(({ key: _key, ...rest }) => rest),
    alternate,
    weeks: alternate ? ['A', 'B'] : ['both'],
    versions,
    teacherChanges: st.teacherChanges,
    issues,
    missingPeriods: needs.reduce((n, x) => n + Math.max(0, x.periods - x.placed), 0),
    extraPeriods: st.extra,
    can: { edit: canEdit, publish: canEdit && !!draft },
    publishFrom: publishWindow(c, a, y, info.division.id),
    readOnlyReason: reason,
  };
}

route('GET', '/schools/:id/years/:yid/timetable/divisions/:did', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  return divisionDto(c, s, y, a, divisionInfo(c, s, y, ctx.params.did));
});

/* ---------- placing ---------- */

const keyOf = (e: { day: TtDay; slot: string; week: WeekKey }): string => `${e.day}|${e.slot}|${e.week}`;

/** The second period of a double, or the first when the given one is the second. */
function pairs(entries: readonly TimetableEntryRecord[], layoutSlots: readonly string[], e: TimetableEntryRecord): TimetableEntryRecord[] {
  if (!e.double) return [];
  const i = layoutSlots.indexOf(e.slot);
  const near = [layoutSlots[i - 1], layoutSlots[i + 1]];
  return entries.filter((o) => o !== e && o.day === e.day && o.week === e.week && o.subjectId === e.subjectId && o.double && near.includes(o.slot));
}

interface Prepared {
  s: SchoolRecord;
  y: AcademicYearRecord;
  a: TtAcc;
  info: DivInfo;
  layout: Layout;
  date: string;
  alloc: AllocState;
}

function prepare(c: Caller, params: Record<string, string>): Prepared {
  const { s, y, a } = context(c, params);
  const info = divisionInfo(c, s, y, params.did);
  requireDivisionChange(c, s, y, a, info);
  const group = classGroupOf(info.cls.key);
  if (!group || info.pre) throw badRequest('PRE_PRIMARY', 'Pre-primary has a class teacher only. It has no period timetable.');
  const date = asOfDate(y, c.today);
  return { s, y, a, info, layout: layoutFor(c.db, y, group, date), date, alloc: allocationAt(c.db, y.id, date) };
}

const blocked = (code: string, message: string, problems: ProblemDto[]): HttpError => new HttpError(409, code, message, { details: { problems } });

route('PUT', '/schools/:id/years/:yid/timetable/divisions/:did/cells', (ctx) => {
  const c = caller(ctx);
  const p = prepare(c, ctx.params);
  const { s, y, info, layout, date, alloc } = p;
  const db = c.db;
  const data = validate(placeSchema, ctx.body) as PlaceInput;
  const group = classGroupOf(info.cls.key);
  if (!group) throw badRequest('PRE_PRIMARY', 'Pre-primary has no period timetable.');
  const rules = rulesOf(db, s.id).rules;
  if (!rules.alternate[group] && data.week !== 'both') throw fieldError('week', 'This class group has the same timetable every week');
  const day = layout.days.find((d) => d.day === data.day);
  if (!day || !day.working) throw fieldError('day', `${data.day} is not a working day`, 'DAY_NOT_WORKING');
  const labels = day.slots.filter((x) => ['period', 'zero', 'extra'].includes(x.type)).map((x) => x.label);
  if (!labels.includes(data.slot)) throw fieldError('slot', `${data.slot} is not a teaching slot on ${data.day}`, 'SLOT_NOT_FOUND');
  const first = requirementsOf(db, info.division).find((r) => r.subjectId === data.subjectId);
  if (!first) throw fieldError('subjectId', `${info.label} does not teach this subject`);

  const working = workingVersion(db, info.division.id, date);
  const base = working ? entriesOf(db, working.id) : [];
  const members = first.electiveGroupId ? requirementsOf(db, info.division).filter((r) => r.electiveGroupId === first.electiveGroupId) : [first];

  const slots: string[] = [data.slot];
  if (data.double) {
    const next = labels[labels.indexOf(data.slot) + 1];
    const slotAt = day.slots.findIndex((x) => x.label === data.slot);
    if (!next || day.slots[slotAt + 1]?.label !== next) throw fieldError('double', 'A double period needs the next period right after, with no break between', 'DOUBLE_NO_SLOT');
    slots.push(next);
  }
  const doubled = slots.length === 2;

  // what the new cells replace
  const gone = new Set<TimetableEntryRecord>();
  for (const slot of slots) {
    for (const e of base) {
      if (e.day === data.day && e.slot === slot && weeksOverlap(e.week, data.week)) {
        gone.add(e);
        for (const q of pairs(base, labels, e)) gone.add(q);
      }
    }
  }
  const kept = base.filter((e) => !gone.has(e));
  const book = new CellBook(schoolCells(db, y, date, new Set([info.division.id])));
  for (const cell of cellsOf(kept, info.division.id, layout)) book.add(cell);
  const check = checkContext(db, s, y, date, alloc);

  const fresh: TimetableEntryRecord[] = [];
  const warnings: ProblemDto[] = [];
  const hard: ProblemDto[] = [];
  for (const slot of slots) {
    const t = layout.days.find((d) => d.day === data.day)?.slots.find((x) => x.label === slot);
    if (!t) continue;
    for (const m of members) {
      const parts = partsOf(alloc, info.division.id, m.subjectId);
      const part = m === first ? (data.part ?? (parts.length === 1 ? 'whole' : null)) : 'whole';
      const seat = parts.find((x) => x.part === part);
      if (!seat) throw fieldError('part', 'Choose theory or practical');
      const subject = db.subjects.find((x) => x.id === m.subjectId);
      if (!seat.staffId) throw badRequest('NO_TEACHER', `${subject?.name ?? 'This subject'} has no teacher yet. Allocate one in Teacher allocation first.`);
      const options = subject ? roomOptions(db, s.id, subject.code) : [];
      const cell: PlacedCell = {
        divisionId: info.division.id,
        day: data.day,
        slot,
        week: data.week,
        subjectId: m.subjectId,
        staffId: seat.staffId,
        roomId: null,
        start: toMinutes(t.start),
        end: toMinutes(t.end),
        part: seat.part,
      };
      if (first.electiveGroupId) cell.blockId = first.electiveGroupId;
      if (doubled) cell.double = true;
      if (m === first && data.roomId !== undefined && data.roomId !== null) {
        const room = db.rooms.find((r) => r.id === data.roomId && r.schoolId === s.id && r.status === 'in_use');
        if (!room) throw fieldError('roomId', 'Choose a room of this school that is in use');
        if (options.length > 0 && !options.includes(room.id)) throw fieldError('roomId', `${subject?.name ?? 'This subject'} needs a ${room.type === 'lab' ? 'lab' : 'special'} room`);
        cell.roomId = room.id;
      } else if (options.length > 0) {
        cell.roomId = options.find((rid) => !placementProblems({ ...cell, roomId: rid }, book, check).some((q) => q.kind === 'room_clash')) ?? options[0] ?? null;
      }
      const problems = placementProblems(cell, book, check, (o) => isSameSlot(o, cell));
      hard.push(...hardProblems(problems).map(problemDto));
      warnings.push(...softProblems(problems).map(problemDto));
      book.add(cell);
      const entry: TimetableEntryRecord = { id: '', versionId: '', day: cell.day, slot: cell.slot, week: cell.week, subjectId: cell.subjectId, staffId: cell.staffId, roomId: cell.roomId, part: seat.part };
      if (doubled) entry.double = true;
      if (cell.blockId) entry.blockId = cell.blockId;
      fresh.push(entry);
    }
  }
  const uniqueHard = [...new Map(hard.map((x) => [x.message, x])).values()];
  if (uniqueHard.length > 0) throw blocked('PLACEMENT_BLOCKED', uniqueHard[0]?.message ?? 'This cannot be placed here.', uniqueHard);
  const uniqueWarn = [...new Map(warnings.map((x) => [x.message, x])).values()];
  if (uniqueWarn.length > 0 && !data.confirm) throw blocked('CONFIRM_WARNINGS', uniqueWarn[0]?.message ?? 'Check this placement.', uniqueWarn);

  const draft = ensureDraft(db, s.id, y, info.division.id, date, c.ctx.now);
  const drop = new Set([...gone].map(keyOf));
  db.timetableEntries = db.timetableEntries.filter((e) => !(e.versionId === draft.id && drop.has(keyOf(e))));
  for (const e of fresh) db.timetableEntries.push({ ...e, id: id('tte'), versionId: draft.id });
  const dto: PlaceDto = { placed: fresh.length, warnings: uniqueWarn };
  return dto;
});

route('DELETE', '/schools/:id/years/:yid/timetable/divisions/:did/cells', (ctx) => {
  const c = caller(ctx);
  const { s, y, info, layout, date } = prepare(c, ctx.params);
  const db = c.db;
  const day = ctx.query.day as TtDay | undefined;
  const slot = ctx.query.slot;
  const week = (ctx.query.week ?? 'both') as WeekKey;
  const working = workingVersion(db, info.division.id, date);
  const base = working ? entriesOf(db, working.id) : [];
  const labels = layout.days.find((d) => d.day === day)?.slots.map((x) => x.label) ?? [];
  const hit = base.filter((e) => e.day === day && e.slot === slot && e.week === week);
  if (hit.length === 0) throw new HttpError(404, 'NOT_FOUND', 'There is nothing in this period.');
  const gone = new Set<TimetableEntryRecord>(hit);
  for (const e of hit) for (const q of pairs(base, labels, e)) gone.add(q);
  const draft = ensureDraft(db, s.id, y, info.division.id, date, c.ctx.now);
  const drop = new Set([...gone].map(keyOf));
  db.timetableEntries = db.timetableEntries.filter((e) => !(e.versionId === draft.id && drop.has(keyOf(e))));
  tidyDraft(db, info.division.id);
  return { deleted: gone.size };
});

/** A draft left with no cells and nothing published before it is removed (the division is empty again). */
function tidyDraft(db: MockDb, divisionId: string): void {
  const draft = draftOf(db, divisionId);
  if (draft && entriesOf(db, draft.id).length === 0 && publishedOf(db, divisionId).length === 0) {
    db.timetableVersions.splice(db.timetableVersions.indexOf(draft), 1);
  }
}

route('POST', '/schools/:id/years/:yid/timetable/divisions/:did/auto-fill', (ctx) => {
  const c = caller(ctx);
  const { s, y, info, layout, date, alloc } = prepare(c, ctx.params);
  const lock = lockReasonOf(c.db, info, layout, alloc);
  if (lock) throw badRequest('TIMETABLE_LOCKED', lock);
  const out = fillDivision(c.db, s, y, info, date, c.today, c.ctx.now);
  logEvent('timetable_autofilled', `${info.label} at ${s.name}: ${out.placed} periods placed, by ${c.person.name}`, c.person.id);
  const dto: AutoFillDto = out;
  return dto;
});

route('POST', '/schools/:id/years/:yid/timetable/divisions/:did/clear', (ctx) => {
  const c = caller(ctx);
  const { s, y, info, date } = prepare(c, ctx.params);
  const working = workingVersion(c.db, info.division.id, date);
  if (!working || entriesOf(c.db, working.id).length === 0) throw badRequest('NOTHING_TO_CLEAR', 'There is nothing to clear.');
  const draft = ensureDraft(c.db, s.id, y, info.division.id, date, c.ctx.now);
  c.db.timetableEntries = c.db.timetableEntries.filter((e) => e.versionId !== draft.id);
  tidyDraft(c.db, info.division.id);
  logEvent('timetable_cleared', `${info.label} at ${s.name}, by ${c.person.name}`, c.person.id);
  return { cleared: true };
});

route('POST', '/schools/:id/years/:yid/timetable/divisions/:did/discard', (ctx) => {
  const c = caller(ctx);
  const { info } = prepare(c, ctx.params);
  const draft = draftOf(c.db, info.division.id);
  if (!draft) throw badRequest('NO_DRAFT', 'There is no draft to discard.');
  c.db.timetableEntries = c.db.timetableEntries.filter((e) => e.versionId !== draft.id);
  c.db.timetableVersions.splice(c.db.timetableVersions.indexOf(draft), 1);
  return { discarded: true };
});

route('POST', '/schools/:id/years/:yid/timetable/divisions/:did/publish', (ctx) => {
  const c = caller(ctx);
  const { s, y, a, info, layout, date, alloc } = prepare(c, ctx.params);
  const db = c.db;
  const data = validate(publishSchema, ctx.body) as { effectiveFrom: string; anyway?: boolean };
  const draft = draftOf(db, info.division.id);
  if (!draft) throw badRequest('NO_DRAFT', 'There is nothing new to publish.');
  const from = data.effectiveFrom;
  if (from < y.start || from > y.end) throw fieldError('effectiveFrom', `Must be inside ${y.name}`);
  if (isRunning(y, c.today) && from < c.today && !a.backdate) throw fieldError('effectiveFrom', 'Only the Principal or a Trustee can start a timetable from a past date', 'BACKDATE_NOT_ALLOWED');
  const last = publishedOf(db, info.division.id).pop();
  if (last?.effectiveFrom && from <= last.effectiveFrom) throw fieldError('effectiveFrom', `Must be after ${formatDate(last.effectiveFrom)}, when version ${last.version} starts`, 'PUBLISH_DATE');
  const entries = entriesOf(db, draft.id);
  const group = classGroupOf(info.cls.key);
  const rules = rulesOf(db, s.id).rules;
  const needs = needsOf(db, s, info, alloc, entries, group ? rules.alternate[group] : false);
  const missing = needs.reduce((n, x) => n + Math.max(0, x.periods - x.placed), 0);
  const extra = needs.reduce((n, x) => n + Math.max(0, x.placed - x.periods), 0);
  if (missing > 0 && !data.anyway) throw new HttpError(409, 'CONFIRM_INCOMPLETE', `${missing} ${missing === 1 ? 'period is' : 'periods are'} still not placed. You can place them first, or publish anyway and finish later in a new version.`, { details: { missing } });
  if (extra > 0) throw badRequest('TIMETABLE_OVER', `${extra} ${extra === 1 ? 'period is' : 'periods are'} more than the subjects need. Remove them, then publish.`);
  const issues = issuesOf(c, s, y, info, date, alloc, cellsOf(entries, info.division.id, layout));
  if (issues.length > 0) throw blocked('PUBLISH_BLOCKED', issues[0]?.message ?? 'Fix the problems first.', issues);
  // the teachers who teach from the start date
  const startState = allocationAt(db, y.id, from);
  for (const e of entries) e.staffId = teacherFor(startState, info.division.id, e.subjectId, e.part);
  const version = (publishedOf(db, info.division.id).pop()?.version ?? 0) + 1;
  draft.status = 'published';
  draft.version = version;
  draft.effectiveFrom = from;
  draft.publishedBy = c.person.name;
  draft.publishedAt = c.ctx.now;
  if (missing > 0) draft.unplaced = missing;
  logEvent('timetable_published', `${info.label} at ${s.name}, version ${version} from ${formatDate(from)}${missing > 0 ? `, ${missing} periods not placed` : ''}, by ${c.person.name}`, c.person.id);
  const dto: PublishDto = { version, effectiveFrom: from, unplaced: missing };
  return dto;
});

/* ---------- teacher and room views ---------- */

function weekView(c: Caller, s: SchoolRecord, y: AcademicYearRecord, title: string, pick: (cell: PlacedCell) => boolean, text: (cell: PlacedCell, info: Map<string, DivInfo>) => { text: string; detail: string }, load: WeekViewDto['load'], elsewhere: string[]): WeekViewDto {
  const date = asOfDate(y, c.today);
  const infos = new Map(divisionsOf(c.db, y.id).map((i) => [i.division.id, i]));
  const cells = schoolCells(c.db, y, date).filter(pick);
  const rows = new Map<string, { key: string; label: string; start: string; end: string }>();
  const out: WeekViewCellDto[] = [];
  for (const cell of cells) {
    const key = `${fromMinutes(cell.start)}-${fromMinutes(cell.end)}`;
    if (!rows.has(key)) rows.set(key, { key, label: '', start: fromMinutes(cell.start), end: fromMinutes(cell.end) });
    const t = text(cell, infos);
    out.push({ day: cell.day, slot: key, week: cell.week, start: fromMinutes(cell.start), end: fromMinutes(cell.end), text: t.text, detail: t.detail });
  }
  const sorted = [...rows.values()].sort((p, q) => toMinutes(p.start) - toMinutes(q.start)).map((r, i) => ({ ...r, label: `Period ${i + 1}` }));
  const rules = rulesOf(c.db, s.id).rules;
  const alternate = rules.alternate.primary || rules.alternate.upper;
  const days = TT_DAYS.filter((d) => layoutHasDay(y, d));
  return { title, load, rows: sorted, days, cells: out, weeks: alternate ? ['A', 'B'] : ['both'], elsewhere };
}

function layoutHasDay(y: AcademicYearRecord, day: TtDay): boolean {
  return day !== 'Sat' ? y.workingDays.includes(day) : y.saturdayRule !== 'all_off';
}

route('GET', '/schools/:id/years/:yid/timetable/teachers/:tid', (ctx) => {
  const c = caller(ctx);
  const { s, y } = context(c, ctx.params);
  const staff = c.db.staff.find((x) => x.id === ctx.params.tid && x.schoolId === s.id);
  if (!staff) throw new HttpError(404, 'NOT_FOUND', 'This teacher was not found.');
  const subjectName = (sid: string) => c.db.subjects.find((x) => x.id === sid)?.name ?? '';
  const elsewhere = c.db.staff
    .filter((o) => o.personId === staff.personId && o.id !== staff.id && o.schoolId !== s.id && o.orgId === staff.orgId && o.status !== 'left')
    .map((o) => c.db.schools.find((x) => x.id === o.schoolId)?.name ?? '')
    .filter(Boolean);
  const date = asOfDate(y, c.today);
  const mine = schoolCells(c.db, y, date).filter((cell) => cell.staffId === staff.id);
  const view = weekView(
    c,
    s,
    y,
    personName(c.db, staff),
    (cell) => cell.staffId === staff.id,
    (cell, infos) => ({ text: `${infos.get(cell.divisionId)?.label ?? ''} ${subjectName(cell.subjectId)}`.trim(), detail: cell.roomId ? (c.db.rooms.find((r) => r.id === cell.roomId)?.name ?? '') : '' }),
    { periods: mine.filter((cell) => cell.week !== 'B').length, limit: limitOf(c.db, staff) },
    elsewhere,
  );
  // Flow 13e: the proxy periods of this week appear in the grid with a Proxy tag (they are not part of the timetable or of the weekly load)
  const proxies = proxiesInWeek(c.db, s.id, staff.id, date);
  if (proxies.length === 0) return view;
  const rows = new Map(view.rows.map((r) => [r.key, r]));
  for (const r of proxies) {
    const day = ttDayOf(r.date);
    if (!day || !view.days.includes(day)) continue;
    const key = `${r.start}-${r.end}`;
    if (!rows.has(key)) rows.set(key, { key, label: '', start: r.start, end: r.end });
    view.cells.push({ day, slot: key, week: 'both', start: r.start, end: r.end, text: `${divisionLabelOf(c.db, r.divisionId)} ${r.subjectId ? subjectName(r.subjectId) : ''}`.trim(), detail: `For ${personNameOf(c.db, r.absentStaffId) ?? ''}, ${formatDate(r.date)}`, proxy: true, date: r.date });
  }
  view.rows = [...rows.values()].sort((p, q) => toMinutes(p.start) - toMinutes(q.start)).map((r, i) => ({ ...r, label: `Period ${i + 1}` }));
  return view;
});

route('GET', '/schools/:id/years/:yid/timetable/rooms/:rid', (ctx) => {
  const c = caller(ctx);
  const { s, y } = context(c, ctx.params);
  const room = c.db.rooms.find((x) => x.id === ctx.params.rid && x.schoolId === s.id);
  if (!room) throw new HttpError(404, 'NOT_FOUND', 'This room was not found.');
  const subjectName = (sid: string) => c.db.subjects.find((x) => x.id === sid)?.name ?? '';
  return weekView(
    c,
    s,
    y,
    room.name,
    (cell) => cell.roomId === room.id,
    (cell, infos) => ({ text: `${infos.get(cell.divisionId)?.label ?? ''} ${subjectName(cell.subjectId)}`.trim(), detail: cell.staffId ? personName(c.db, c.db.staff.find((x) => x.id === cell.staffId)!) : '' }),
    null,
    [],
  );
});

/* ---------- rules ---------- */

const starterLimitFor = (designationName: string, general: number): number => LIMIT_STARTERS.find((l) => l.name === designationName)?.limit ?? general;

function rulesDto(c: Caller, s: SchoolRecord, a: TtAcc): RulesDto {
  const rec = rulesOf(c.db, s.id);
  const dsgs = c.db.designations.filter((d) => d.schoolId === s.id && d.teaching).sort((p, q) => p.name.localeCompare(q.name));
  const open = !schoolLock(c, s);
  return {
    schoolId: s.id,
    maxPerDay: rec.rules.maxPerDay,
    maxPerWeek: rec.rules.maxPerWeek,
    maxInRow: rec.rules.maxInRow,
    maxSubjectPerDay: rec.rules.maxSubjectPerDay,
    alternate: { ...rec.rules.alternate },
    weekAStart: rec.rules.weekAStart,
    designations: dsgs.map((d) => {
      const starter = starterLimit(c.db, s.id, d.name);
      const limit = rec.designationLimits[d.id] ?? starter;
      return { id: d.id, name: d.name, limit, custom: limit !== starter, starter };
    }),
    starterNote: STARTER_LIMIT_NOTE,
    can: { change: open && a.bell },
    readOnlyReason: schoolLock(c, s)?.message ?? (a.bell ? null : ttReason(c, s, { status: 'current' } as AcademicYearRecord, false)),
  };
}

route('GET', '/schools/:id/timetable-rules', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return rulesDto(c, s, ttAccess(c, s));
});

route('PUT', '/schools/:id/timetable-rules', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = ttAccess(c, s);
  requireChange(c, s, a.bell);
  const data = validate(rulesSchema, ctx.body) as RulesInput;
  if ((data.alternate.primary || data.alternate.upper) && !data.weekAStart) throw fieldError('weekAStart', 'Enter a date in the first Week A');
  const years = c.db.academicYears.filter((y) => y.schoolId === s.id).map((y) => y.id);
  for (const group of ['primary', 'upper'] as const) {
    if (data.alternate[group]) continue;
    for (const yearId of years) {
      for (const info of divisionsOf(c.db, yearId)) {
        if (classGroupOf(info.cls.key) !== group) continue;
        const used = versionsOf(c.db, info.division.id).some((v) => entriesOf(c.db, v.id).some((e) => e.week !== 'both'));
        if (used) throw fieldError('alternate', `${info.label} has periods placed for Week A or Week B. Clear them before turning alternate weeks off.`, 'ALTERNATE_IN_USE');
      }
    }
  }
  const valid = new Set(c.db.designations.filter((d) => d.schoolId === s.id && d.teaching).map((d) => d.id));
  const limits: Record<string, number> = {};
  for (const [did, n] of Object.entries(data.designationLimits)) {
    if (!valid.has(did)) continue;
    const name = c.db.designations.find((d) => d.id === did)?.name ?? '';
    if (n !== starterLimitFor(name, data.maxPerWeek)) limits[did] = n;
  }
  const rules = { maxPerDay: data.maxPerDay, maxPerWeek: data.maxPerWeek, maxInRow: data.maxInRow, maxSubjectPerDay: data.maxSubjectPerDay, alternate: { ...data.alternate }, weekAStart: data.weekAStart };
  const rec = c.db.timetableRules.find((r) => r.schoolId === s.id);
  if (rec) {
    rec.rules = rules;
    rec.designationLimits = limits;
  } else {
    c.db.timetableRules.push({ schoolId: s.id, rules, designationLimits: limits });
  }
  logEvent('timetable_rules_changed', `Timetable rules at ${s.name}, by ${c.person.name}`, c.person.id);
  return rulesDto(c, s, a);
});
