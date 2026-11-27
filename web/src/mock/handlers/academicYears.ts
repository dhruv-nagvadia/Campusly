import type {
  EventDto,
  EventInput,
  HolidayDto,
  HolidayInput,
  TemplateAcceptInput,
  TemplateLoadDto,
  TemplatePreviewDto,
  YearCan,
  YearDto,
  YearInput,
  YearListDto,
  YearRefDto,
  YearStatusInput,
} from '@/api/dto/academic';
import { VIEW_ONLY_BANNER } from '@/domain/access';
import {
  countSchoolDays,
  defaultSaturdayRule,
  suggestedYear,
  workingDatesIn,
  weekdaysOf,
  yearLengthIsNormal,
  yearLengthText,
  yearLengthTooLong,
  yearName,
  YEAR_CLOSED_TEXT,
  YEAR_LENGTH_CONFIRM,
  MAX_YEAR_MONTHS,
} from '@/domain/academic';
import { templateCovers, templateHolidays, TEMPLATE_PUBLISHED_UNTIL } from '@/domain/holidayTemplate';
import { ARCHIVED_BANNER, scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import { formatDate } from '@/lib/format';
import { id } from '@/lib/ids';
import { eventSchema, holidaySchema, yearSchema, yearStatusSchema } from '@/lib/validationAcademic';
import { calendarSourceRemoved } from '../calendarService';
import { copyClasses, createClassesFromProfile, currentYearOf, syncSchoolYear } from '../academicService';
import type { AcademicYearRecord, MockDb, SchoolRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { billingStopped, caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 6, part 1: academic years and the school calendar (holidays and events).
 * Contract: docs/flows/6-academic-year-classes-subjects/0-requirements.md section 14.
 * The helpers at the top are shared with the structure handlers (classes, subjects, rooms).
 */

export const NO_EDIT = 'Your role can only view this.';

/* ---------- who may do what ---------- */

export interface Acc {
  /** Create, edit, make current and close a year. */
  year: boolean;
  /** Reopen a closed year. */
  reopen: boolean;
  /** Holidays and events. */
  calendar: boolean;
  /** "all": every class; "scope": the classes of the Coordinator's scope; "view": none. */
  structure: 'all' | 'scope' | 'view';
  scope: LeaderScope | null;
  rooms: boolean;
  subjects: boolean;
}

const VIEW: Acc = { year: false, reopen: false, calendar: false, structure: 'view', scope: null, rooms: false, subjects: false };

export function accessFor(c: Caller, s: SchoolRecord): Acc {
  if (c.kind === 'trust') {
    const full = c.caps.editSetup;
    return full ? { year: true, reopen: true, calendar: true, structure: 'all', scope: null, rooms: true, subjects: true } : VIEW;
  }
  switch (c.assignment.roleKey) {
    case 'principal':
      return { year: true, reopen: false, calendar: true, structure: 'all', scope: null, rooms: true, subjects: true };
    case 'administrative_officer':
      return { ...VIEW, calendar: true, rooms: true };
    case 'coordinator': {
      const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === 'coordinator' && l.since <= c.today && (!l.until || l.until > c.today));
      return lead ? { ...VIEW, structure: 'scope', scope: lead.scope, subjects: true } : VIEW;
    }
    default:
      return VIEW;
  }
}

/** The class may be changed by this person. */
export const inScope = (a: Acc, key: ClassKey): boolean => a.structure === 'all' || (a.structure === 'scope' && !!a.scope && scopeCovers(a.scope, key));

/** Why nothing in this school can be changed (archived, suspended or the subscription ended), or null. */
export function schoolLock(c: Caller, s: SchoolRecord): { code: string; message: string } | null {
  if (s.status === 'archived') return { code: 'SCHOOL_ARCHIVED', message: ARCHIVED_BANNER };
  if (s.status === 'suspended') return { code: 'SCHOOL_SUSPENDED', message: 'This school is suspended. Contact Campusly support.' };
  if (billingStopped(c, s)) return { code: 'PAYMENT_NEEDED', message: "This school's subscription has ended. An Owner can pay from Subscription and billing." };
  return null;
}

/** The reason line of a screen the person cannot change, or null when they can change something. */
export function viewReason(c: Caller, s: SchoolRecord, canChange: boolean): string | null {
  const lock = schoolLock(c, s);
  if (lock) return lock.message;
  if (canChange) return null;
  return c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_EDIT;
}

/** Throws unless the role may change this and the school is open. */
export function requireChange(c: Caller, s: SchoolRecord, allowed: boolean): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  if (!allowed) throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_EDIT);
}

/* ---------- lookups ---------- */

export const isEditableYear = (y: AcademicYearRecord): boolean => y.status !== 'closed' || !!y.reopen;

export function findYear(c: Caller, s: SchoolRecord, yearId: string | undefined): AcademicYearRecord {
  const y = c.db.academicYears.find((x) => x.id === yearId && x.schoolId === s.id);
  if (!y) throw notFound('This academic year was not found.');
  return y;
}

/** A Closed year cannot be changed unless it was reopened. */
export function requireOpenYear(y: AcademicYearRecord): void {
  if (!isEditableYear(y)) throw forbidden('YEAR_CLOSED', YEAR_CLOSED_TEXT(y.name));
}

export const yearRef = (y: AcademicYearRecord): YearRefDto => ({ id: y.id, name: y.name, status: y.status, reopened: !!y.reopen, editable: isEditableYear(y) });

const holidaysOf = (db: MockDb, yearId: string) => db.holidays.filter((h) => h.yearId === yearId);

const schoolDaysOf = (db: MockDb, y: AcademicYearRecord): number =>
  countSchoolDays(y.start, y.end, y.workingDays, y.saturdayRule, holidaysOf(db, y.id).map((h) => h.date));

/* ---------- DTOs ---------- */

function holidayDto(h: MockDb['holidays'][number]): HolidayDto {
  return { id: h.id, date: h.date, name: h.name, type: h.type, source: h.source };
}

function eventDto(e: MockDb['schoolEvents'][number]): EventDto {
  return { id: e.id, date: e.date, name: e.name, note: e.note ?? '', noTeaching: e.noTeaching };
}

function yearCan(c: Caller, s: SchoolRecord, a: Acc, y: AcademicYearRecord): YearCan {
  const open = !schoolLock(c, s);
  const classes = c.db.classes.some((x) => x.yearId === y.id);
  return {
    edit: open && a.year && isEditableYear(y),
    makeCurrent: open && a.year && y.status === 'upcoming',
    close: open && a.year && (y.status === 'current' || (y.status === 'closed' && !!y.reopen)),
    reopen: open && a.reopen && y.status === 'closed' && !y.reopen,
    remove: open && a.year && y.status === 'upcoming' && !classes,
    calendar: open && a.calendar && isEditableYear(y),
  };
}

export function yearDto(c: Caller, s: SchoolRecord, y: AcademicYearRecord): YearDto {
  const a = accessFor(c, s);
  const can = yearCan(c, s, a, y);
  const holidays = holidaysOf(c.db, y.id).sort((p, q) => p.date.localeCompare(q.date));
  const canChangeSomething = a.year || a.calendar;
  const reason = schoolLock(c, s)?.message ?? (!isEditableYear(y) ? YEAR_CLOSED_TEXT(y.name) : !canChangeSomething ? (c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_EDIT) : null);
  return {
    ...yearRef(y),
    schoolId: s.id,
    schoolName: s.name,
    start: y.start,
    end: y.end,
    lengthText: yearLengthText(y.start, y.end),
    terms: y.terms.map((t) => ({ id: t.id, name: t.name, start: t.start, end: t.end })),
    workingDays: [...y.workingDays],
    saturdayRule: y.saturdayRule,
    schoolDays: schoolDaysOf(c.db, y),
    holidays: holidays.map(holidayDto),
    events: c.db.schoolEvents
      .filter((e) => e.yearId === y.id)
      .sort((p, q) => p.date.localeCompare(q.date))
      .map(eventDto),
    classCount: c.db.classes.filter((x) => x.yearId === y.id).length,
    reopen: y.reopen ? { ...y.reopen } : null,
    closedBy: y.closedBy ?? null,
    closedAt: y.closedAt ?? null,
    createdBy: y.createdBy,
    current: currentSummary(c, s.id),
    can,
    readOnlyReason: reason,
    templateUntil: TEMPLATE_PUBLISHED_UNTIL,
  };
}

function currentSummary(c: Caller, schoolId: string): YearDto['current'] {
  const y = currentYearOf(c.db, schoolId);
  if (!y) return null;
  const classIds = new Set(c.db.classes.filter((x) => x.yearId === y.id).map((x) => x.id));
  return {
    name: y.name,
    start: y.start,
    end: y.end,
    classCount: classIds.size,
    divisionCount: c.db.divisions.filter((d) => classIds.has(d.classId)).length,
    holidayCount: holidaysOf(c.db, y.id).length,
  };
}

/* ---------- list and create ---------- */

route('GET', '/schools/:id/years', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  const years = c.db.academicYears
    .filter((y) => y.schoolId === s.id)
    .sort((x, y) => y.start.localeCompare(x.start))
    .map((y) => ({
      ...yearRef(y),
      start: y.start,
      end: y.end,
      termCount: y.terms.length,
      schoolDays: schoolDaysOf(c.db, y),
      holidayCount: holidaysOf(c.db, y.id).length,
      classCount: c.db.classes.filter((x) => x.yearId === y.id).length,
    }));
  const lastEnd = years.length > 0 ? (years[0]?.end ?? null) : null;
  const dto: YearListDto = {
    schoolId: s.id,
    schoolName: s.name,
    years,
    suggested: suggestedYear(lastEnd, s.yearStartMonth, c.today),
    copySources: years.filter((y) => y.classCount > 0).map((y) => ({ id: y.id, name: y.name })),
    defaults: { workingDays: weekdaysOf(s.workingDays), saturdayRule: defaultSaturdayRule(s.workingDays) },
    can: { create: a.year && !schoolLock(c, s) },
    readOnlyReason: viewReason(c, s, a.year),
  };
  return dto;
});

/** The messages that stop a year from being saved with these dates. Throws a field error. */
function checkYearDates(c: Caller, s: SchoolRecord, data: YearInput, existing?: AcademicYearRecord): string {
  const name = yearName(data.start);
  const others = c.db.academicYears.filter((y) => y.schoolId === s.id && y.id !== existing?.id);
  const overlap = others.find((y) => data.start <= y.end && data.end >= y.start);
  if (overlap) throw fieldError('start', `Overlaps ${overlap.name} (${formatDate(overlap.start)} to ${formatDate(overlap.end)})`, 'YEAR_OVERLAP');
  if (others.some((y) => y.name === name)) throw fieldError('start', `${name} already exists`, 'YEAR_EXISTS');
  if (yearLengthTooLong(data.start, data.end)) throw fieldError('end', `A year can be at most ${MAX_YEAR_MONTHS} months`);
  if (!yearLengthIsNormal(data.start, data.end) && !data.confirmLength) throw badRequest('CONFIRM_LENGTH', YEAR_LENGTH_CONFIRM(data.start, data.end));
  return name;
}

function loadTemplateInto(c: Caller, y: AcademicYearRecord, accepted?: readonly string[]): number {
  const have = new Set(holidaysOf(c.db, y.id).map((h) => h.date));
  const only = accepted ? new Set(accepted) : null;
  let added = 0;
  for (const h of templateHolidays(y.start, y.end)) {
    if (have.has(h.date) || (only && !only.has(h.date))) continue;
    c.db.holidays.push({ id: id('hol'), yearId: y.id, date: h.date, name: h.name, type: h.type, source: 'template' });
    have.add(h.date);
    added++;
  }
  return added;
}

route('POST', '/schools/:id/years', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  requireChange(c, s, a.year);
  const data = validate(yearSchema, ctx.body) as YearInput;
  const name = checkYearDates(c, s, data);
  if (data.startClasses === 'copy') {
    const from = c.db.academicYears.find((y) => y.id === data.copyFromYearId && y.schoolId === s.id);
    if (!from || !c.db.classes.some((x) => x.yearId === from.id)) throw fieldError('copyFromYearId', 'Choose a year that has classes');
  }
  if (data.startClasses === 'profile' && s.ranges.length === 0) throw fieldError('startClasses', 'The school profile has no class range. Add one in School profile first.');
  const year: AcademicYearRecord = {
    id: id('yr'),
    orgId: s.orgId,
    schoolId: s.id,
    name,
    start: data.start,
    end: data.end,
    status: 'upcoming',
    terms: data.terms.map((t) => ({ id: id('trm'), name: t.name.trim(), start: t.start, end: t.end })),
    workingDays: weekdaysOf(data.workingDays),
    saturdayRule: data.saturdayRule,
    createdBy: c.person.name,
    createdAt: c.ctx.now,
  };
  c.db.academicYears.push(year);
  if (data.loadHolidays) loadTemplateInto(c, year);
  if (data.startClasses === 'profile') createClassesFromProfile(c.db, s, year);
  if (data.startClasses === 'copy') copyClasses(c.db, { id: data.copyFromYearId ?? '' }, year);
  s.loaded.subjects = Math.max(s.loaded.subjects, c.db.subjects.filter((x) => x.schoolId === s.id).length);
  logEvent('year_created', `${name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return yearDto(c, s, year);
});

route('GET', '/schools/:id/years/:yid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return yearDto(c, s, findYear(c, s, ctx.params.yid));
});

route('PATCH', '/schools/:id/years/:yid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  requireChange(c, s, a.year);
  const year = findYear(c, s, ctx.params.yid);
  requireOpenYear(year);
  const data = validate(yearSchema, ctx.body) as YearInput;
  const name = checkYearDates(c, s, data, year);
  const outside = holidaysOf(c.db, year.id).filter((h) => h.date < data.start || h.date > data.end).length + c.db.schoolEvents.filter((e) => e.yearId === year.id && (e.date < data.start || e.date > data.end)).length;
  if (outside > 0) throw fieldError(data.start > year.start ? 'start' : 'end', `${outside} holidays or events fall outside these dates. Remove them first.`, 'OUTSIDE_DATES');
  year.name = name;
  year.start = data.start;
  year.end = data.end;
  year.terms = data.terms.map((t, i) => ({ id: year.terms[i]?.id ?? id('trm'), name: t.name.trim(), start: t.start, end: t.end }));
  year.workingDays = weekdaysOf(data.workingDays);
  year.saturdayRule = data.saturdayRule;
  syncSchoolYear(c.db, s);
  logEvent('year_changed', `${name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return yearDto(c, s, year);
});

route('DELETE', '/schools/:id/years/:yid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  requireChange(c, s, a.year);
  const year = findYear(c, s, ctx.params.yid);
  if (year.status !== 'upcoming' || c.db.classes.some((x) => x.yearId === year.id)) {
    throw badRequest('YEAR_HAS_DATA', `${year.name} has data and cannot be deleted.`);
  }
  c.db.academicYears.splice(c.db.academicYears.indexOf(year), 1);
  c.db.holidays = c.db.holidays.filter((h) => h.yearId !== year.id);
  c.db.schoolEvents = c.db.schoolEvents.filter((e) => e.yearId !== year.id);
  // Flow 14a-3: an Upcoming year only holds hidden calendar entries
  c.db.calendarEntries = c.db.calendarEntries.filter((e) => e.yearId !== year.id);
  logEvent('year_deleted', `${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return { deleted: true };
});

/* ---------- status: make current, close, reopen ---------- */

route('POST', '/schools/:id/years/:yid/status', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  const data = validate(yearStatusSchema, ctx.body) as YearStatusInput;
  requireChange(c, s, data.action === 'reopen' ? a.reopen : a.year);
  if (data.action === 'reopen' && !a.reopen) throw forbidden('OWNER_ONLY', 'Only an Owner or Full access trustee can reopen a closed year.');
  const year = findYear(c, s, ctx.params.yid);
  switch (data.action) {
    case 'make_current': {
      if (year.status !== 'upcoming') throw badRequest('NOT_UPCOMING', 'Only an Upcoming year can be made current.');
      const before = currentYearOf(c.db, s.id);
      if (before) {
        before.status = 'closed';
        before.closedBy = c.person.name;
        before.closedAt = c.ctx.now;
        before.reopen = undefined;
      }
      year.status = 'current';
      year.madeCurrentAt = c.ctx.now;
      logEvent('year_made_current', `${year.name} at ${s.name}${before ? `, ${before.name} closed` : ''}, by ${c.person.name}`, c.person.id);
      break;
    }
    case 'close': {
      if (year.status === 'current') {
        year.status = 'closed';
        year.closedBy = c.person.name;
        year.closedAt = c.ctx.now;
      } else if (year.status === 'closed' && year.reopen) {
        year.reopen = undefined;
        year.closedBy = c.person.name;
        year.closedAt = c.ctx.now;
      } else {
        throw badRequest('NOT_CURRENT', 'Only the Current year can be closed.');
      }
      logEvent('year_closed', `${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
      break;
    }
    case 'reopen': {
      if (year.status !== 'closed' || year.reopen) throw badRequest('NOT_CLOSED', 'Only a Closed year can be reopened.');
      year.reopen = { by: c.person.name, at: c.ctx.now, reason: data.reason?.trim() ?? '' };
      logEvent('year_reopened', `${year.name} at ${s.name}, ${year.reopen.reason}, by ${c.person.name}`, c.person.id);
      break;
    }
  }
  syncSchoolYear(c.db, s);
  return yearDto(c, s, year);
});

/* ---------- holidays ---------- */

function calendarYear(c: Caller, s: SchoolRecord, yearId: string | undefined): { year: AcademicYearRecord } {
  const a = accessFor(c, s);
  requireChange(c, s, a.calendar);
  const year = findYear(c, s, yearId);
  requireOpenYear(year);
  return { year };
}

const outside = (y: AcademicYearRecord, date: string): boolean => date < y.start || date > y.end;

route('POST', '/schools/:id/years/:yid/holidays', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { year } = calendarYear(c, s, ctx.params.yid);
  const data = validate(holidaySchema, ctx.body) as HolidayInput;
  const have = new Set(holidaysOf(c.db, year.id).map((h) => h.date));
  let dates: string[];
  if (data.from && data.to) {
    if (outside(year, data.from)) throw fieldError('from', `Outside ${year.name}`);
    if (outside(year, data.to)) throw fieldError('to', `Outside ${year.name}`);
    dates = workingDatesIn(data.from, data.to, year.workingDays, year.saturdayRule).filter((d) => !have.has(d));
    if (dates.length === 0) throw fieldError('from', 'Every working day in this range is already a holiday, or there is none', 'NO_DAYS');
  } else {
    const date = data.date ?? '';
    if (outside(year, date)) throw fieldError('date', `Outside ${year.name}`);
    if (have.has(date)) throw fieldError('date', 'Already a holiday');
    dates = [date];
  }
  for (const date of dates) c.db.holidays.push({ id: id('hol'), yearId: year.id, date, name: data.name.trim(), type: data.type, source: 'manual' });
  logEvent('holiday_added', `${data.name.trim()} (${dates.length} ${dates.length === 1 ? 'day' : 'days'}) in ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  const dto: TemplateLoadDto = { year: yearDto(c, s, year), added: dates.length, note: null };
  return dto;
});

route('DELETE', '/schools/:id/years/:yid/holidays/:hid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { year } = calendarYear(c, s, ctx.params.yid);
  const h = c.db.holidays.find((x) => x.id === ctx.params.hid && x.yearId === year.id);
  if (!h) throw notFound('This holiday was not found.');
  c.db.holidays.splice(c.db.holidays.indexOf(h), 1);
  calendarSourceRemoved(c.db, s, 'holiday', h, ctx.now);
  logEvent('holiday_removed', `${h.name} (${h.date}) in ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return yearDto(c, s, year);
});

const templateNote = (year: AcademicYearRecord): string | null => (templateCovers(year.end) ? null : `The Gujarat list is published until ${formatDate(TEMPLATE_PUBLISHED_UNTIL)}. Add the later holidays by hand.`);

route('GET', '/schools/:id/years/:yid/holidays/template', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { year } = calendarYear(c, s, ctx.params.yid);
  const have = new Set(holidaysOf(c.db, year.id).map((h) => h.date));
  const dto: TemplatePreviewDto = {
    items: templateHolidays(year.start, year.end).map((h) => ({ date: h.date, name: h.name, type: h.type, added: have.has(h.date) })),
    note: templateNote(year),
  };
  return dto;
});

route('POST', '/schools/:id/years/:yid/holidays/load-template', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { year } = calendarYear(c, s, ctx.params.yid);
  const body = (ctx.body ?? {}) as TemplateAcceptInput;
  const added = loadTemplateInto(c, year, Array.isArray(body.dates) ? body.dates : undefined);
  logEvent('holidays_loaded', `Gujarat list reviewed and accepted, ${added} added to ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  const dto: TemplateLoadDto = { year: yearDto(c, s, year), added, note: templateNote(year) };
  return dto;
});

/* ---------- events ---------- */

route('POST', '/schools/:id/years/:yid/events', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { year } = calendarYear(c, s, ctx.params.yid);
  const data = validate(eventSchema, ctx.body) as EventInput;
  if (outside(year, data.date)) throw fieldError('date', `Outside ${year.name}`);
  c.db.schoolEvents.push({ id: id('evt'), yearId: year.id, name: data.name.trim(), date: data.date, note: data.note?.trim() || undefined, noTeaching: data.noTeaching });
  logEvent('event_added', `${data.name.trim()} on ${data.date} in ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return yearDto(c, s, year);
});

route('DELETE', '/schools/:id/years/:yid/events/:eid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { year } = calendarYear(c, s, ctx.params.yid);
  const e = c.db.schoolEvents.find((x) => x.id === ctx.params.eid && x.yearId === year.id);
  if (!e) throw notFound('This event was not found.');
  c.db.schoolEvents.splice(c.db.schoolEvents.indexOf(e), 1);
  calendarSourceRemoved(c.db, s, 'event', e, ctx.now);
  logEvent('event_removed', `${e.name} (${e.date}) in ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return yearDto(c, s, year);
});
