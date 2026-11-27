import type { HolidayType } from '@/domain/academic';
import { dayKindOf } from '@/domain/academic';
import { CAL_MSG, groupSourceRows, type CalendarType, type SourceRowFacts } from '@/domain/calendar';
import { IST_MS, joinLabels } from '@/domain/communication';
import { CLASS_LABELS, classIndex } from '@/domain/school';
import type { CalAccess } from './calendarAccess';
import { resolveAudience, type ResolvedAudience } from './communicationDelivery';
import type { AcademicYearRecord, CalendarEntryRecord, CircularRecord, MockDb, PersonRecord, SchoolRecord } from './db';
import { HttpError, badRequest } from './http';

/**
 * Shared data rules of the school calendar (Flow 14a-3): years, entries, Flow 6 rows and their groups, classes and audiences, and the link to a
 * circular. No messages are sent here (calendarService.ts). This file must not import circularService (circularService imports it).
 */

/** What every service function of the flow receives. */
export interface CalX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: CalAccess;
  now: number;
  today: string;
  /** The message of the school lock (archived, suspended, payment stopped) when nothing can be changed, else null. */
  lock: string | null;
  /** May this person open the circular (results page, link)? Hooks without a person pass `() => true`. */
  canSeeCircular: (c: CircularRecord) => boolean;
}

export const dayOf = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);

/* ---------- years ---------- */

export const yearEditable = (y: AcademicYearRecord): boolean => y.status !== 'closed' || !!y.reopen;
export const yearsOf = (db: MockDb, schoolId: string): AcademicYearRecord[] => db.academicYears.filter((y) => y.schoolId === schoolId);
export const currentYearOf = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => yearsOf(db, schoolId).find((y) => y.status === 'current');

/** The Current year, else the nearest Upcoming year, else the latest Closed year. */
export function defaultYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  const ys = yearsOf(db, schoolId);
  return (
    ys.find((y) => y.status === 'current') ??
    ys.filter((y) => y.status === 'upcoming').sort((a, b) => a.start.localeCompare(b.start))[0] ??
    ys.filter((y) => y.status === 'closed').sort((a, b) => b.start.localeCompare(a.start))[0]
  );
}

export function yearOrDefault(db: MockDb, schoolId: string, yearId: string | undefined): AcademicYearRecord {
  const y = yearId ? yearsOf(db, schoolId).find((v) => v.id === yearId) : defaultYear(db, schoolId);
  if (!y) throw new HttpError(404, 'NOT_FOUND', 'This academic year was not found.');
  return y;
}

/** The year that holds a date (used by the hooks of later flows). */
export const yearOfDate = (db: MockDb, schoolId: string, date: string): AcademicYearRecord | undefined =>
  yearsOf(db, schoolId).find((y) => y.start <= date && date <= y.end && y.status !== 'closed') ?? yearsOf(db, schoolId).find((y) => y.start <= date && date <= y.end);

/* ---------- entries ---------- */

export const entriesOf = (db: MockDb, schoolId: string, yearId: string): CalendarEntryRecord[] => db.calendarEntries.filter((e) => e.schoolId === schoolId && e.yearId === yearId);

export function entryOrThrow(db: MockDb, schoolId: string, id: string | undefined): CalendarEntryRecord {
  const e = db.calendarEntries.find((v) => v.id === id && v.schoolId === schoolId);
  if (!e) throw new HttpError(404, 'NOT_FOUND', 'This entry was not found.');
  return e;
}

export const seriesOf = (db: MockDb, e: CalendarEntryRecord): CalendarEntryRecord[] =>
  e.seriesId ? db.calendarEntries.filter((v) => v.seriesId === e.seriesId).sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id)) : [e];

/** This entry and the later ones of its series (by date). */
export const followingOf = (db: MockDb, e: CalendarEntryRecord): CalendarEntryRecord[] => seriesOf(db, e).filter((v) => v.id === e.id || v.from > e.from || (v.from === e.from && v.id > e.id));

/* ---------- Flow 6 rows and a copy's facts ---------- */

export interface Resolved {
  title: string;
  type: CalendarType;
  from: string;
  to: string;
  noTeaching: boolean;
  holidayKind: HolidayType | null;
}

/** Title, type and dates of an entry: a Flow 6 copy reads them from the rows now (CR5), the others from the entry. */
export function resolveEntry(db: MockDb, e: CalendarEntryRecord): Resolved {
  if (e.source === 'holiday') {
    const rows = db.holidays.filter((h) => e.sourceIds.includes(h.id)).sort((a, b) => a.date.localeCompare(b.date));
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (first && last) return { title: first.name, type: 'holiday', from: first.date, to: last.date, noTeaching: false, holidayKind: first.type };
  } else if (e.source === 'event') {
    const rows = db.schoolEvents.filter((v) => e.sourceIds.includes(v.id)).sort((a, b) => a.date.localeCompare(b.date));
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (first && last) return { title: first.name, type: 'event', from: first.date, to: last.date, noTeaching: first.noTeaching, holidayKind: null };
  }
  return { title: e.title, type: e.type, from: e.from, to: e.to, noTeaching: false, holidayKind: null };
}

/** Writes the Flow 6 facts back to the entry (the "last known values"). */
export function syncCopy(db: MockDb, e: CalendarEntryRecord): void {
  if (e.source !== 'holiday' && e.source !== 'event') return;
  const r = resolveEntry(db, e);
  e.title = r.title;
  e.type = r.type;
  e.from = r.from;
  e.to = r.to;
}

export const lockReasonOf = (e: Pick<CalendarEntryRecord, 'source'>): string | null =>
  e.source === 'holiday' ? CAL_MSG.sourceLockedHoliday : e.source === 'event' ? CAL_MSG.sourceLockedEvent : e.source === 'exam' ? CAL_MSG.sourceLockedExam : e.source === 'ptm' ? CAL_MSG.sourceLockedPtm : null;

export interface SourceGroup {
  source: 'holiday' | 'event';
  ids: string[];
  title: string;
  from: string;
  to: string;
  days: number;
  holidayKind: HolidayType | null;
  noTeaching: boolean;
}

export const isWorkingOn = (y: AcademicYearRecord) => (date: string): boolean => dayKindOf(date, y.workingDays, y.saturdayRule).kind === 'working';

/** Flow 6 rows of the year that no entry copies yet, grouped as parents see them (CR5): consecutive working days of one name are one group. */
export function uncoveredGroups(db: MockDb, y: AcademicYearRecord, entries: readonly CalendarEntryRecord[]): SourceGroup[] {
  const taken = new Set(entries.filter((e) => e.source === 'holiday' || e.source === 'event').flatMap((e) => e.sourceIds));
  const hol: SourceRowFacts[] = db.holidays.filter((h) => h.yearId === y.id && !taken.has(h.id)).map((h) => ({ id: h.id, date: h.date, name: h.name, kind: h.type }));
  const out: SourceGroup[] = groupSourceRows(hol, isWorkingOn(y)).map((g) => {
    const first = g[0] as SourceRowFacts;
    const last = g[g.length - 1] as SourceRowFacts;
    return { source: 'holiday' as const, ids: g.map((r) => r.id), title: first.name, from: first.date, to: last.date, days: g.length, holidayKind: first.kind as HolidayType, noTeaching: false };
  });
  for (const ev of db.schoolEvents.filter((v) => v.yearId === y.id && !taken.has(v.id))) {
    out.push({ source: 'event', ids: [ev.id], title: ev.name, from: ev.date, to: ev.date, days: 1, holidayKind: null, noTeaching: ev.noTeaching });
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.title.localeCompare(b.title));
}

/* ---------- classes and audiences ---------- */

export const classesOf = (db: MockDb, schoolId: string, yearId: string) =>
  db.classes.filter((c) => c.schoolId === schoolId && c.yearId === yearId).sort((a, b) => classIndex(a.key) - classIndex(b.key));

/** "All classes", "Class 7", "Class 7 and Class 8". */
export function classLabelOf(db: MockDb, classIds: readonly string[]): string {
  if (classIds.length === 0) return 'All classes';
  const cls = classIds.map((i) => db.classes.find((c) => c.id === i)).filter((c): c is NonNullable<typeof c> => !!c).sort((a, b) => classIndex(a.key) - classIndex(b.key));
  return joinLabels(cls.map((c) => CLASS_LABELS[c.key]));
}

export const classCountOf = (db: MockDb, schoolId: string, yearId: string, classIds: readonly string[]): number => (classIds.length > 0 ? classIds.length : classesOf(db, schoolId, yearId).length);

/** The families an entry concerns, worked out now (CR3: live, no snapshot). */
export const audienceOf = (db: MockDb, school: SchoolRecord, yearId: string, classIds: readonly string[]): ResolvedAudience =>
  resolveAudience(db, school, yearId, classIds.length > 0 ? { type: 'class', ids: classIds } : { type: 'school', ids: [] });

/** Class ids that are not classes of this school and year (empty list when all are fine). */
export function unknownClasses(db: MockDb, schoolId: string, yearId: string, classIds: readonly string[]): string[] {
  const known = new Set(classesOf(db, schoolId, yearId).map((c) => c.id));
  return classIds.filter((i) => !known.has(i));
}

/* ---------- the link to a circular (CR11) ---------- */

const LIVE_LINK = ['sent', 'withdrawn', 'awaiting'];
export const isStaffNotice = (c: CircularRecord): boolean => c.audience.type === 'staff';

/** The circular an entry is linked to, if that circular still exists and was not returned or cancelled. */
export function linkedCircular(db: MockDb, e: Pick<CalendarEntryRecord, 'id' | 'circularId'>): CircularRecord | undefined {
  const c = e.circularId ? db.circulars.find((v) => v.id === e.circularId) : undefined;
  return c && LIVE_LINK.includes(c.status) && c.calendarEntryId === e.id ? c : undefined;
}

/** The entry a circular is linked to (the circular's own field is checked against the entry). */
export function linkedEntry(db: MockDb, c: Pick<CircularRecord, 'id' | 'calendarEntryId'>): CalendarEntryRecord | undefined {
  const e = c.calendarEntryId ? db.calendarEntries.find((v) => v.id === c.calendarEntryId) : undefined;
  return e && e.circularId === c.id ? e : undefined;
}

const NOT_SENT = 'Choose a circular that was sent.';

/** Checks that a circular may be linked to an entry of this year; returns it. Throws the contract errors. */
export function circularForLink(db: MockDb, schoolId: string, yearId: string, entryId: string | undefined, circularId: string): CircularRecord {
  const c = db.circulars.find((v) => v.id === circularId && v.schoolId === schoolId);
  if (!c || isStaffNotice(c)) throw badRequest('VALIDATION_ERROR', NOT_SENT, { circularId: NOT_SENT });
  if (entryId && c.calendarEntryId === entryId) return c;
  if (c.status !== 'sent') throw badRequest('VALIDATION_ERROR', NOT_SENT, { circularId: NOT_SENT });
  if (c.yearId !== yearId) throw badRequest('VALIDATION_ERROR', 'Choose a circular of this school year.', { circularId: 'Choose a circular of this school year.' });
  const other = linkedEntry(db, c);
  if (other && other.id !== entryId) throw new HttpError(409, 'LINK_TAKEN', CAL_MSG.linkTaken, { fields: { circularId: CAL_MSG.linkTaken } });
  return c;
}

/** Writes both sides of the link; an earlier link of the entry is removed. */
export function linkEntry(db: MockDb, e: CalendarEntryRecord, c: CircularRecord): void {
  if (e.circularId && e.circularId !== c.id) {
    const old = db.circulars.find((v) => v.id === e.circularId);
    if (old && old.calendarEntryId === e.id) delete old.calendarEntryId;
  }
  e.circularId = c.id;
  c.calendarEntryId = e.id;
}

export function unlinkEntry(db: MockDb, e: CalendarEntryRecord): void {
  const old = e.circularId ? db.circulars.find((v) => v.id === e.circularId) : undefined;
  if (old && old.calendarEntryId === e.id) delete old.calendarEntryId;
  delete e.circularId;
}

/**
 * The circular composer names an entry (`calendarEntryId`): the entry must be of this school and year, active, and have no other circular (CR11).
 * Called before a circular is saved; `circularId` is the circular being edited, if any.
 */
export function checkEntryForCircular(db: MockDb, schoolId: string, yearId: string, entryId: string, circularId?: string): CalendarEntryRecord {
  const e = db.calendarEntries.find((v) => v.id === entryId && v.schoolId === schoolId);
  const bad = (m: string): HttpError => badRequest('VALIDATION_ERROR', m, { calendarEntryId: m });
  if (!e) throw bad('Choose a calendar entry of this school.');
  if (e.yearId !== yearId) throw bad('Choose a calendar entry of this school year.');
  if (e.status !== 'active') throw bad('Choose an entry that is not cancelled.');
  const has = linkedCircular(db, e);
  if (has && has.id !== circularId) throw new HttpError(409, 'LINK_TAKEN', CAL_MSG.entryLinkTaken, { fields: { calendarEntryId: CAL_MSG.entryLinkTaken } });
  return e;
}
