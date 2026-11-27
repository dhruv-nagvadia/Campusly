import type { BellGapDto, BellInput, BellListDto, BellScheduleDto } from '@/api/dto/timetable';
import { addDaysIso, daysBetween } from '@/domain/academic';
import { classGroupOf, CLASS_GROUPS, daysText, hasValidity, isTeachingSlot, appliesToGroup, scheduleProblems, schedulesConflict, scheduleSpan, TT_DAYS, type ClassGroup, type TtDay } from '@/domain/timetable';
import { id } from '@/lib/ids';
import { bellSchema } from '@/lib/validationTimetable';
import type { AcademicYearRecord, BellScheduleRecord, MockDb, SchoolRecord } from '../db';
import { badRequest, HttpError } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { createStandardSchedules, divisionsOf, entriesOf, isWorkingWeekday, schedulesOf, slotsOf, versionsOf } from '../timetableService';
import { findYear, requireChange, requireOpenYear, yearRef } from './academicYears';
import { ttAccess, ttReason, type TtAcc } from './allocation';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 7, part 2: bell schedules of a school's year. Contract: docs/flows/7-allocation-bell-timetable/0-requirements.md section 14.
 * Several schedules per year (Primary, Middle and Secondary, Summer, Winter, a Saturday one) each with its own days and dates.
 */

const farFuture = '9999-12-31';

function scheduleDto(r: BellScheduleRecord, y: AcademicYearRecord): BellScheduleDto {
  const slots = slotsOf(r);
  return {
    id: r.id,
    name: r.name,
    appliesTo: r.appliesTo,
    days: TT_DAYS.filter((d) => r.days.includes(d)),
    validFrom: r.validFrom,
    validUntil: r.validUntil ?? null,
    slots: slots.map((x) => ({ type: x.type, name: x.name, label: x.label, start: x.start, end: x.end })),
    teachingCount: slots.filter((x) => isTeachingSlot(x.type)).length,
    span: scheduleSpan(slots),
    seasonal: hasValidity(r, y),
  };
}

/** Groups the school teaches in this year. */
function groupsOf(db: MockDb, y: AcademicYearRecord): ClassGroup[] {
  const present = new Set<ClassGroup>();
  for (const cls of db.classes.filter((x) => x.yearId === y.id)) {
    const g = classGroupOf(cls.key);
    if (g) present.add(g);
  }
  return CLASS_GROUPS.filter((g) => present.has(g));
}

/** Working weekdays of a group that no schedule covers for the whole year. */
function gapsOf(db: MockDb, y: AcademicYearRecord): BellGapDto[] {
  const all = schedulesOf(db, y.id);
  const out: BellGapDto[] = [];
  for (const group of groupsOf(db, y)) {
    const missing: TtDay[] = [];
    let partial = false;
    for (const day of TT_DAYS) {
      if (!isWorkingWeekday(y, day)) continue;
      const spans = all
        .filter((r) => appliesToGroup(r.appliesTo, group) && r.days.includes(day))
        .map((r) => ({ from: r.validFrom, to: r.validUntil || farFuture }))
        .sort((p, q) => p.from.localeCompare(q.from));
      if (spans.length === 0) {
        missing.push(day);
        continue;
      }
      let reach = addDaysIso(y.start, -1);
      for (const sp of spans) {
        if (sp.from > addDaysIso(reach, 1)) break;
        if (sp.to > reach) reach = sp.to;
      }
      if (reach < y.end) {
        missing.push(day);
        partial = true;
      }
    }
    if (missing.length > 0) {
      const label = group === 'primary' ? 'Primary classes' : 'Middle and Secondary classes';
      out.push({ group, days: missing, message: `${label}: ${daysText(missing)} ${partial ? 'have no bell schedule for some dates' : 'have no bell schedule'}. A timetable cannot be built for those days.` });
    }
  }
  return out;
}

function listDto(c: Caller, s: SchoolRecord, y: AcademicYearRecord, a: TtAcc): BellListDto {
  const db = c.db;
  const groups = groupsOf(db, y);
  return {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(y),
    yearStart: y.start,
    yearEnd: y.end,
    schedules: schedulesOf(db, y.id).map((r) => scheduleDto(r, y)),
    gaps: gapsOf(db, y),
    hasPrimary: groups.includes('primary'),
    hasUpper: groups.includes('upper'),
    copySources: db.academicYears
      .filter((x) => x.schoolId === s.id && x.id !== y.id && db.bellSchedules.some((b) => b.yearId === x.id))
      .sort((p, q) => q.start.localeCompare(p.start))
      .map((x) => ({ id: x.id, name: x.name })),
    can: { change: a.bell && !ttReason(c, s, y, true) },
    readOnlyReason: ttReason(c, s, y, a.bell),
  };
}

function context(c: Caller, params: Record<string, string>): { s: SchoolRecord; y: AcademicYearRecord; a: TtAcc } {
  const s = findSchool(c, params.id);
  return { s, y: findYear(c, s, params.yid), a: ttAccess(c, s) };
}

/** Labels of teaching slots that placed timetable cells of this schedule's classes and days use. */
function usage(db: MockDb, y: AcademicYearRecord, r: Pick<BellScheduleRecord, 'appliesTo' | 'days'>): { labels: Map<string, Set<string>> } {
  const labels = new Map<string, Set<string>>();
  for (const info of divisionsOf(db, y.id)) {
    const group = classGroupOf(info.cls.key);
    if (!group || !appliesToGroup(r.appliesTo, group)) continue;
    for (const v of versionsOf(db, info.division.id)) {
      for (const e of entriesOf(db, v.id)) {
        if (!r.days.includes(e.day)) continue;
        const set = labels.get(e.slot) ?? new Set<string>();
        set.add(info.label);
        labels.set(e.slot, set);
      }
    }
  }
  return { labels };
}

function readInput(y: AcademicYearRecord, body: unknown): BellInput {
  const data = validate(bellSchema, body) as BellInput;
  const problems = scheduleProblems({ ...data, validUntil: data.validUntil ?? null }, y);
  const first = Object.entries(problems)[0];
  if (first) throw badRequest('VALIDATION_ERROR', first[1], problems);
  return data;
}

function checkClash(c: Caller, y: AcademicYearRecord, data: BellInput, self?: string): void {
  const draft = { id: self ?? 'new', appliesTo: data.appliesTo, days: data.days, validFrom: data.validFrom, validUntil: data.validUntil ?? null };
  const other = schedulesOf(c.db, y.id).find((r) => schedulesConflict(draft, r));
  if (other) {
    const shared = TT_DAYS.filter((d) => data.days.includes(d) && other.days.includes(d));
    throw fieldError('days', `${other.name} already covers ${daysText(shared)} for these classes in these dates. Change the days or the dates.`, 'BELL_OVERLAP');
  }
  const twin = schedulesOf(c.db, y.id).find((r) => r.id !== self && r.name.trim().toLowerCase() === data.name.trim().toLowerCase());
  if (twin) throw fieldError('name', 'A schedule with this name already exists', 'BELL_NAME_EXISTS');
}

route('GET', '/schools/:id/years/:yid/bell-schedules', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  return listDto(c, s, y, a);
});

route('POST', '/schools/:id/years/:yid/bell-schedules', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  requireChange(c, s, a.bell);
  requireOpenYear(y);
  const data = readInput(y, ctx.body);
  checkClash(c, y, data);
  const rec: BellScheduleRecord = {
    id: id('bel'),
    schoolId: s.id,
    yearId: y.id,
    name: data.name.trim(),
    appliesTo: data.appliesTo,
    days: TT_DAYS.filter((d) => data.days.includes(d)),
    validFrom: data.validFrom,
    slots: data.slots.map((x) => ({ type: x.type, name: x.name.trim(), start: x.start, end: x.end })),
    createdBy: c.person.name,
  };
  if (data.validUntil) rec.validUntil = data.validUntil;
  c.db.bellSchedules.push(rec);
  logEvent('bell_schedule_created', `${rec.name} at ${s.name} (${y.name}), by ${c.person.name}`, c.person.id);
  return listDto(c, s, y, a);
});

route('PATCH', '/schools/:id/years/:yid/bell-schedules/:bid', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  requireChange(c, s, a.bell);
  requireOpenYear(y);
  const rec = c.db.bellSchedules.find((r) => r.id === ctx.params.bid && r.yearId === y.id);
  if (!rec) throw new HttpError(404, 'NOT_FOUND', 'This bell schedule was not found.');
  const data = readInput(y, ctx.body);
  checkClash(c, y, data, rec.id);
  const next = { appliesTo: data.appliesTo, days: TT_DAYS.filter((d) => data.days.includes(d)), slots: data.slots };
  const kept = new Set(slotsOfInput(next.slots));
  const used = usage(c.db, y, rec).labels;
  for (const [label, divisions] of used) {
    if (!kept.has(label)) {
      const list = [...divisions].sort((p, q) => p.localeCompare(q, undefined, { numeric: true }));
      throw badRequest('BELL_SLOT_IN_USE', `${label} is used in the timetable of ${list.slice(0, 3).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}. Clear those periods first.`, { slots: `${label} is used in a timetable` });
    }
  }
  const lost = rec.days.filter((d) => !next.days.includes(d));
  const lostUse = [...usage(c.db, y, { appliesTo: rec.appliesTo, days: lost }).labels.keys()];
  if (lost.length > 0 && lostUse.length > 0) throw badRequest('BELL_DAY_IN_USE', `${daysText(lost)} already ${lost.length === 1 ? 'has' : 'have'} placed periods in a timetable. Clear those periods first.`, { days: 'A timetable uses this day' });
  rec.name = data.name.trim();
  rec.appliesTo = data.appliesTo;
  rec.days = next.days;
  rec.validFrom = data.validFrom;
  if (data.validUntil) rec.validUntil = data.validUntil;
  else delete rec.validUntil;
  rec.slots = data.slots.map((x) => ({ type: x.type, name: x.name.trim(), start: x.start, end: x.end }));
  logEvent('bell_schedule_changed', `${rec.name} at ${s.name} (${y.name}), by ${c.person.name}`, c.person.id);
  return listDto(c, s, y, a);
});

function slotsOfInput(slots: BellInput['slots']): string[] {
  return slotsOf({ slots }).map((x) => x.label);
}

route('DELETE', '/schools/:id/years/:yid/bell-schedules/:bid', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  requireChange(c, s, a.bell);
  requireOpenYear(y);
  const rec = c.db.bellSchedules.find((r) => r.id === ctx.params.bid && r.yearId === y.id);
  if (!rec) throw new HttpError(404, 'NOT_FOUND', 'This bell schedule was not found.');
  const used = usage(c.db, y, rec).labels;
  if (used.size > 0) {
    const all = new Set([...used.values()].flatMap((v) => [...v]));
    throw badRequest('BELL_IN_USE', `${rec.name} is used by the timetable of ${all.size} ${all.size === 1 ? 'division' : 'divisions'}. Clear those timetables first.`);
  }
  c.db.bellSchedules.splice(c.db.bellSchedules.indexOf(rec), 1);
  logEvent('bell_schedule_deleted', `${rec.name} at ${s.name} (${y.name}), by ${c.person.name}`, c.person.id);
  return listDto(c, s, y, a);
});

route('POST', '/schools/:id/years/:yid/bell-schedules/standard', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  requireChange(c, s, a.bell);
  requireOpenYear(y);
  if (schedulesOf(c.db, y.id).length > 0) throw badRequest('BELL_EXISTS', `${y.name} already has bell schedules.`);
  createStandardSchedules(c.db, s, y, c.person.name);
  logEvent('bell_schedule_created', `Standard schedules at ${s.name} (${y.name}), by ${c.person.name}`, c.person.id);
  return listDto(c, s, y, a);
});

route('POST', '/schools/:id/years/:yid/bell-schedules/copy', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  requireChange(c, s, a.bell);
  requireOpenYear(y);
  const body = (ctx.body ?? {}) as { fromYearId?: string };
  const from = c.db.academicYears.find((x) => x.id === body.fromYearId && x.schoolId === s.id && x.id !== y.id);
  if (!from) throw fieldError('fromYearId', 'Choose the year to copy from');
  const source = schedulesOf(c.db, from.id);
  if (source.length === 0) throw fieldError('fromYearId', `${from.name} has no bell schedules`);
  if (schedulesOf(c.db, y.id).length > 0) throw badRequest('BELL_EXISTS', `${y.name} already has bell schedules.`);
  const shift = daysBetween(from.start, y.start);
  const move = (d: string): string => {
    const out = addDaysIso(d, shift);
    return out > y.end ? y.end : out < y.start ? y.start : out;
  };
  for (const r of source) {
    const copy: BellScheduleRecord = { ...r, id: id('bel'), yearId: y.id, validFrom: move(r.validFrom), slots: r.slots.map((x) => ({ ...x })), days: [...r.days], createdBy: c.person.name };
    if (r.validUntil) copy.validUntil = move(r.validUntil);
    c.db.bellSchedules.push(copy);
  }
  logEvent('bell_schedule_created', `Copied from ${from.name} to ${y.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return listDto(c, s, y, a);
});
