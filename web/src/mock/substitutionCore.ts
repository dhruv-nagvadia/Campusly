import type { CandidateDto, UnavailableDto } from '@/api/dto/substitutions';
import { eachDate } from '@/domain/academic';
import type { HalfDay } from '@/domain/leave';
import { scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import {
  breachText,
  CANDIDATE_LIMIT,
  DAY_SLOT,
  DEFAULT_PROXY_RULES,
  exceedsPeriodsPerDay,
  IN_ROW_WARN,
  limitBreaches,
  longestRun,
  needKeyOf,
  periodInHalf,
  rankCandidates,
  reasonText,
  weekDatesOf,
  type AwaySource,
  type CannotTakeReason,
  type CoverType,
  type LimitBreach,
  type ProxyRules,
  type RankFacts,
} from '@/domain/substitution';
import { classGroupOf, CellBook, fromMinutes, isTeachingSlot, plainWeekOf, toMinutes, type ClassGroup, type PlacedCell, type WeekKey } from '@/domain/timetable';
import { monthOf } from '@/domain/staffAttendance';
import { id } from '@/lib/ids';
import type { AssignmentRecord, MockDb, OnDutyEntryRecord, PersonRecord, ProxyRulesRecord, SchoolRecord, StaffRecord, SubstitutionRecord } from './db';
import { HttpError } from './http';
import { logEvent } from './services';
import { teachersOf as classTeachersOf } from './attendanceService';
import { activeNow, staffName, typeOf } from './leaveService';
import { evalDay, expectedOn, calendarKind, indexPunches, istMinutes, settingsOf, tell, waivedKeys, type SaX } from './staffAttendanceService';
import { lockedOn } from './staffMonth';
import { departmentOfId, designationOf } from './staffService';
import {
  allocationAt,
  asOfDate,
  canTeach,
  cellsOf,
  checkContext,
  divisionsOf,
  entriesOf,
  inForceVersion,
  isTeaching,
  layoutFor,
  rulesOf as timetableRulesOf,
  slotTime,
  teachersOf,
  ttDayOf,
  yearAt,
  type DivInfo,
  type Layout,
} from './timetableService';

/**
 * Flow 13e proxy and substitution on the mock server: who is away on a date, the needs worked out from the published timetables,
 * candidates and their ranking, and assigning, changing, removing and releasing. Rules are in src/domain/substitution.ts.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md (3n, 3o, 4F R47 to R60).
 */

export interface SubX {
  db: MockDb;
  school: SchoolRecord;
  now: number;
  today: string;
}

/* ---------- rules ---------- */

export function proxyRulesRec(db: MockDb, school: Pick<SchoolRecord, 'id'>): ProxyRulesRecord {
  let r = db.proxyRules.find((x) => x.schoolId === school.id);
  if (!r) {
    r = { schoolId: school.id, rules: { ...DEFAULT_PROXY_RULES, exemptDesignations: [...DEFAULT_PROXY_RULES.exemptDesignations] }, saved: false, updatedBy: 'Campusly', updatedAt: Date.now() };
    db.proxyRules.push(r);
  }
  return r;
}

export const proxyRulesOf = (db: MockDb, school: Pick<SchoolRecord, 'id'>): ProxyRules => proxyRulesRec(db, school).rules;

/* ---------- access (R49) ---------- */

export interface SubCaller {
  db: MockDb;
  person: PersonRecord;
  kind: 'trust' | 'school';
  assignment: AssignmentRecord;
  today: string;
}

export interface SubAccess {
  kind: 'trust' | 'school';
  role: string;
  staffId: string | null;
  /** Principal, Vice Principal and (when the school allows) the Administrative Officer run the whole school's chart. */
  manageAll: boolean;
  /** Coordinator and Section Head: the classes of their scope. */
  scope: LeaderScope | null;
  principal: boolean;
  hr: boolean;
  trustee: boolean;
}

export function subAccess(c: SubCaller, school: SchoolRecord): SubAccess {
  const base: SubAccess = { kind: c.kind, role: '', staffId: null, manageAll: false, scope: null, principal: false, hr: false, trustee: false };
  if (c.kind === 'trust') return { ...base, trustee: true };
  const role = c.assignment.roleKey;
  const staff = c.db.staff.find((s) => s.personId === c.person.id && s.schoolId === school.id && s.status !== 'left') ?? c.db.staff.find((s) => s.personId === c.person.id && s.schoolId === school.id);
  const out: SubAccess = { ...base, role, staffId: staff?.id ?? null };
  const rules = proxyRulesOf(c.db, school);
  switch (role) {
    case 'principal':
      return { ...out, manageAll: true, principal: true };
    case 'vice_principal':
      return { ...out, manageAll: true };
    case 'administrative_officer':
      return { ...out, manageAll: rules.administrativeOfficerRuns };
    case 'coordinator':
    case 'section_head': {
      const lead = c.db.leaders.find((l) => l.schoolId === school.id && l.personId === c.person.id && l.role === role && l.since <= c.today && (!l.until || l.until > c.today));
      return { ...out, scope: lead ? lead.scope : null };
    }
    case 'hr_executive':
      return { ...out, hr: true };
    default:
      return out;
  }
}

export const canManageClass = (a: SubAccess, key: ClassKey | null): boolean => a.kind === 'school' && (a.manageAll || (!!a.scope && (key === null || scopeCovers(a.scope, key))));
export const isChartManager = (a: SubAccess): boolean => a.kind === 'school' && (a.manageAll || !!a.scope);

/* ---------- the people ---------- */

export const personNameOf = (db: MockDb, staffId: string | null | undefined): string | null => {
  const st = staffId ? db.staff.find((s) => s.id === staffId) : undefined;
  return st ? staffName(db, st) : null;
};

export const designationName = (db: MockDb, st: StaffRecord): string => designationOf(db, st)?.name ?? '';

/** The chart managers of a school today: people who are told when a substitute cannot take a period. */
export function managerPeople(db: MockDb, school: SchoolRecord, today: string, classKey?: ClassKey): string[] {
  const rules = proxyRulesOf(db, school);
  const out = new Set<string>();
  for (const a of db.assignments) {
    if (a.schoolId !== school.id || !activeNow(a, today)) continue;
    if (a.roleKey === 'principal' || a.roleKey === 'vice_principal' || (a.roleKey === 'administrative_officer' && rules.administrativeOfficerRuns)) out.add(a.personId);
    if (a.roleKey === 'coordinator' || a.roleKey === 'section_head') {
      const lead = db.leaders.find((l) => l.schoolId === school.id && l.personId === a.personId && l.role === a.roleKey && l.since <= today && (!l.until || l.until > today));
      if (lead && (!classKey || scopeCovers(lead.scope, classKey))) out.add(a.personId);
    }
  }
  return [...out];
}

export function isExempt(db: MockDb, school: SchoolRecord, st: StaffRecord, date: string): boolean {
  const rules = proxyRulesOf(db, school);
  if (rules.exemptDesignations.includes(designationName(db, st))) return true;
  return db.proxyExemptions.some((e) => e.schoolId === school.id && e.staffId === st.id && e.from <= date && (!e.to || e.to >= date));
}

/* ---------- who is away (R46) ---------- */

export interface AwayInfo {
  staff: StaffRecord;
  source: AwaySource;
  half: HalfDay;
  /** On duty for some periods only. */
  slots: 'day' | string[];
  /** Last day of the leave. */
  until: string | null;
  code: string | null;
  kind: string | null;
}

interface LeaveHit {
  status: 'Approved' | 'Pending';
  half: HalfDay;
  until: string;
  code: string;
  onDuty: boolean;
}

function leaveHit(db: MockDb, st: StaffRecord, date: string): { approved: LeaveHit | null; pending: LeaveHit | null } {
  let approved: LeaveHit | null = null;
  let pending: LeaveHit | null = null;
  for (const a of db.leaveApplications) {
    if (a.staffId !== st.id || (a.status !== 'Approved' && a.status !== 'Pending') || a.from > date || (a.endedOn ?? a.to) < date) continue;
    for (const p of a.parts) {
      if (p.from > date || p.to < date) continue;
      const hit: LeaveHit = { status: a.status, half: p.half, until: a.endedOn ?? a.to, code: p.typeCode, onDuty: typeOf(db, a.schoolId, p.typeCode)?.kind === 'On duty' };
      if (a.status === 'Approved') {
        if (!approved || (approved.half !== 'none' && hit.half === 'none')) approved = hit;
      } else if (!pending || (pending.half !== 'none' && hit.half === 'none')) pending = hit;
    }
  }
  return { approved, pending };
}

/** Teaching staff who are away on a date, with the reason. Priority: approved leave, on duty, marked absent, not punched, pending leave. */
export function awayOnDate(x: SubX, date: string): Map<string, AwayInfo> {
  const { db, school } = x;
  const out = new Map<string, AwayInfo>();
  if (calendarKind(db, school.id, date).kind !== 'working') return out;
  const rules = proxyRulesOf(db, school);
  const sa: SaX = { db, school, now: x.now, today: x.today };
  const ix = date <= x.today ? indexPunches(db, school.id, date, date) : null;
  const waived = ix ? waivedKeys(db, school.id) : new Set<string>();
  for (const st of teachersOf(db, school.id)) {
    if (!expectedOn(st, date)) continue;
    const { approved, pending } = leaveHit(db, st, date);
    const entry = db.onDutyEntries.find((e) => e.schoolId === school.id && e.staffId === st.id && !e.removedAt && e.from <= date && date <= e.to);
    const marked = db.staffAbsentMarks.some((m) => m.schoolId === school.id && m.staffId === st.id && m.date === date && !m.undoneAt);
    const info = (source: AwaySource, half: HalfDay, slots: 'day' | string[], hit: LeaveHit | null, kind: string | null): AwayInfo => ({ staff: st, source, half, slots, until: hit?.until ?? null, code: hit?.code ?? null, kind });
    if (approved) {
      out.set(st.id, info(approved.onDuty ? 'On duty' : 'Approved leave', approved.half, 'day', approved, approved.onDuty ? 'On duty' : null));
      continue;
    }
    if (entry) {
      out.set(st.id, info('On duty', 'none', entry.periods, null, entry.kind));
      continue;
    }
    if (marked) {
      out.set(st.id, info('Marked absent', 'none', 'day', null, null));
      continue;
    }
    if (ix && !pending && evalDay(sa, ix, waived, st, date).res.status === 'Not punched') {
      out.set(st.id, info('Not punched', 'none', 'day', null, null));
      continue;
    }
    if (pending && rules.pendingCreatesNeeds) out.set(st.id, info('Pending leave', pending.half, 'day', pending, null));
  }
  return out;
}

/** People with a pending leave that day (never suggested as a substitute). */
export function pendingLeaveOn(db: MockDb, st: StaffRecord, date: string): boolean {
  return !!leaveHit(db, st, date).pending;
}

/* ---------- needs from the published timetables (R47) ---------- */

export interface Need {
  key: string;
  date: string;
  division: DivInfo;
  slot: string;
  start: string;
  end: string;
  startMin: number;
  endMin: number;
  subjectId: string | null;
  blockId?: string;
  absent: StaffRecord;
  info: AwayInfo;
  wholeDay: boolean;
  /** 0-based position of the slot among the teaching slots of its day, for the run warning. */
  index: number;
}

export interface Derived {
  year: ReturnType<typeof yearAt>;
  needs: Need[];
  away: Map<string, AwayInfo>;
  /** Away people with no periods to cover. */
  noPeriods: AwayInfo[];
  warnings: string[];
  dayNote: string | null;
}

export const weekMatches = (cell: WeekKey, week: 'A' | 'B' | null): boolean => cell === 'both' || week === null || cell === week;

export function weekOfDate(db: MockDb, school: SchoolRecord, date: string): 'A' | 'B' | null {
  const rules = timetableRulesOf(db, school.id).rules;
  const on = rules.alternate.primary || rules.alternate.upper;
  return on && rules.weekAStart ? plainWeekOf(date, rules.weekAStart) : null;
}

/** The published cells of a school for a date, in the version in force of every division (drafts are not read). */
export function publishedCells(db: MockDb, school: SchoolRecord, date: string, layouts?: Map<ClassGroup, Layout>): PlacedCell[] {
  const year = yearAt(db, school.id, date);
  if (!year) return [];
  const lay = layouts ?? new Map<ClassGroup, Layout>();
  const out: PlacedCell[] = [];
  for (const info of divisionsOf(db, year.id)) {
    const group = classGroupOf(info.cls.key);
    if (!group || info.pre) continue;
    let layout = lay.get(group);
    if (!layout) {
      layout = layoutFor(db, year, group, date);
      lay.set(group, layout);
    }
    const v = inForceVersion(db, info.division.id, date);
    if (v) out.push(...cellsOf(entriesOf(db, v.id), info.division.id, layout));
  }
  return out;
}

export function deriveNeeds(x: SubX, date: string): Derived {
  const { db, school } = x;
  const year = yearAt(db, school.id, date);
  const empty: Derived = { year, needs: [], away: new Map(), noPeriods: [], warnings: [], dayNote: null };
  if (!year) return { ...empty, dayNote: 'No academic year runs on this date.' };
  const cal = calendarKind(db, school.id, date);
  if (cal.kind !== 'working') return { ...empty, dayNote: cal.kind === 'holiday' ? `${cal.note ?? 'Holiday'}: the school is closed.` : `${cal.note ?? 'Weekly off'}: the school is closed.` };
  const day = ttDayOf(date);
  if (!day) return { ...empty, dayNote: 'The school is closed.' };
  const away = awayOnDate(x, date);
  if (away.size === 0) return { ...empty, away };
  const week = weekOfDate(db, school, date);
  const layouts = new Map<ClassGroup, Layout>();
  const needs = new Map<string, Need>();
  const hasCells = new Set<string>();

  for (const info of divisionsOf(db, year.id)) {
    if (info.pre) {
      const cls = classTeachersOf(db, info.division, date).cls;
      const a = cls ? away.get(cls.id) : undefined;
      if (cls && a) {
        const span = layoutFor(db, year, 'primary', date).days.find((d) => d.day === day)?.slots.filter((s) => isTeachingSlot(s.type)) ?? [];
        const start = span.length > 0 ? span.reduce((m, s) => (s.start < m ? s.start : m), span[0]?.start ?? '08:00') : '08:00';
        const end = span.length > 0 ? span.reduce((m, s) => (s.end > m ? s.end : m), span[0]?.end ?? '13:00') : '13:00';
        const key = needKeyOf(date, info.division.id, DAY_SLOT);
        needs.set(key, { key, date, division: info, slot: DAY_SLOT, start, end, startMin: toMinutes(start), endMin: toMinutes(end), subjectId: null, absent: cls, info: a, wholeDay: true, index: 0 });
      }
      continue;
    }
    const group = classGroupOf(info.cls.key);
    if (!group) continue;
    let layout = layouts.get(group);
    if (!layout) {
      layout = layoutFor(db, year, group, date);
      layouts.set(group, layout);
    }
    const v = inForceVersion(db, info.division.id, date);
    if (!v) continue;
    const dayLayout = layout.days.find((d) => d.day === day);
    const teaching = (dayLayout?.slots ?? []).filter((s) => isTeachingSlot(s.type));
    const dayStart = teaching.reduce((m, s) => Math.min(m, toMinutes(s.start)), 24 * 60);
    const dayEnd = teaching.reduce((m, s) => Math.max(m, toMinutes(s.end)), 0);
    for (const e of entriesOf(db, v.id)) {
      if (e.staffId) hasCells.add(e.staffId);
      if (!e.staffId || e.day !== day || !weekMatches(e.week, week)) continue;
      const a = away.get(e.staffId);
      if (!a) continue;
      const t = slotTime(layout, e.day, e.slot);
      if (!t) continue;
      if (a.half !== 'none' && !periodInHalf(t.start, dayStart, dayEnd, a.half)) continue;
      if (a.slots !== 'day' && !a.slots.includes(e.slot)) continue;
      const key = needKeyOf(date, info.division.id, e.slot);
      if (needs.has(key)) continue;
      needs.set(key, {
        key,
        date,
        division: info,
        slot: e.slot,
        start: fromMinutes(t.start),
        end: fromMinutes(t.end),
        startMin: t.start,
        endMin: t.end,
        subjectId: e.subjectId,
        ...(e.blockId ? { blockId: e.blockId } : {}),
        absent: a.staff,
        info: a,
        wholeDay: false,
        index: teaching.findIndex((s) => s.label === e.slot),
      });
    }
  }

  const list = [...needs.values()].sort((a, b) => a.startMin - b.startMin || a.division.label.localeCompare(b.division.label));
  const withNeeds = new Set(list.map((n) => n.absent.id));
  const noPeriods = [...away.values()].filter((a) => !withNeeds.has(a.staff.id));
  const warnings: string[] = [];
  for (const a of noPeriods) {
    if (a.source === 'Approved leave' && !hasCells.has(a.staff.id)) warnings.push(`${staffName(db, a.staff)} has no published timetable, so there are no periods to cover. Check the timetable.`);
  }
  return { year, needs: list, away, noPeriods, warnings, dayNote: null };
}

/* ---------- rows ---------- */

export const rowsOn = (db: MockDb, schoolId: string, date: string): SubstitutionRecord[] => db.substitutions.filter((r) => r.schoolId === schoolId && r.date === date && r.status !== 'Removed');
export const liveRowFor = (db: MockDb, schoolId: string, key: string): SubstitutionRecord | undefined =>
  db.substitutions.find((r) => r.schoolId === schoolId && r.status !== 'Removed' && needKeyOf(r.date, r.divisionId, r.slot) === key);
export const rowKey = (r: Pick<SubstitutionRecord, 'date' | 'divisionId' | 'slot'>): string => needKeyOf(r.date, r.divisionId, r.slot);

/** Teacher cover rows of a person that count towards the limits and the allowance. */
const countsAsProxy = (r: SubstitutionRecord): boolean => r.status !== 'Removed' && r.cover === 'Teacher' && !!r.substituteId;

export function proxyCounts(db: MockDb, schoolId: string, staffId: string, date: string, exceptKey?: string): { today: number; week: number; month: number } {
  const week = new Set(weekDatesOf(date));
  const month = monthOf(date);
  let t = 0;
  let w = 0;
  let m = 0;
  for (const r of db.substitutions) {
    if (r.schoolId !== schoolId || r.substituteId !== staffId || !countsAsProxy(r) || (exceptKey && rowKey(r) === exceptKey)) continue;
    if (r.date === date) t++;
    if (week.has(r.date)) w++;
    if (monthOf(r.date) === month) m++;
  }
  return { today: t, week: w, month: m };
}

/** Re-checks the rows of a date against what is true now (R54): the teacher arrived, the leave was cancelled, the substitute is away, the time moved. */
export function refreshRows(x: SubX, date: string): Derived {
  const d = deriveNeeds(x, date);
  const rows = rowsOn(x.db, x.school.id, date);
  if (rows.length === 0) return d;
  const byKey = new Map(d.needs.map((n) => [n.key, n]));
  const book = new CellBook(publishedCells(x.db, x.school, date));
  const day = ttDayOf(date);
  const week = weekOfDate(x.db, x.school, date);
  for (const r of rows) {
    const need = byKey.get(rowKey(r));
    let attention: string | null = null;
    if (!need) {
      const stillAway = d.away.has(r.absentStaffId);
      if (stillAway) attention = 'This period is no longer on the timetable';
      else {
        const cancelled = x.db.leaveApplications.some((a) => a.staffId === r.absentStaffId && a.from <= date && a.to >= date && a.status === 'Cancelled');
        attention = cancelled ? 'Leave cancelled' : 'Teacher has arrived';
      }
    } else {
      let timeChanged = false;
      if (need.start !== r.start || need.end !== r.end) {
        r.start = need.start;
        r.end = need.end;
        r.revisedAt = x.now;
        timeChanged = true;
      }
      if (r.substituteId && r.cover === 'Teacher') {
        if (d.away.has(r.substituteId)) attention = 'Substitute is away';
        else if (timeChanged && day) {
          const clash = book.ofStaff(r.substituteId).some((c) => c.day === day && weekMatches(c.week, week) && c.start < need.endMin && need.startMin < c.end);
          if (clash) attention = 'Time changed: the substitute now has a class';
        }
      }
    }
    if (r.cannotTake) attention = `Cannot take: ${r.cannotTake.reason === 'Other' && r.cannotTake.text ? r.cannotTake.text : r.cannotTake.reason}`;
    if (attention) {
      r.status = 'Needs attention';
      r.attention = attention;
    } else if (r.status === 'Needs attention') {
      r.status = 'Assigned';
      delete r.attention;
    }
  }
  return d;
}

/* ---------- candidates (R50, R51) ---------- */

export interface CandCtx {
  x: SubX;
  rules: ProxyRules;
  book: CellBook;
  layouts: Map<ClassGroup, Layout>;
  day: NonNullable<ReturnType<typeof ttDayOf>>;
  week: 'A' | 'B' | null;
  away: Map<string, AwayInfo>;
  maxPeriodsPerDay: number;
  busyElsewhere: (staffId: string, start: number, end: number) => string | null;
}

export function candidateCtx(x: SubX, date: string, away: Map<string, AwayInfo>): CandCtx | null {
  const year = yearAt(x.db, x.school.id, date);
  const day = ttDayOf(date);
  if (!year || !day) return null;
  const layouts = new Map<ClassGroup, Layout>();
  const book = new CellBook(publishedCells(x.db, x.school, date, layouts));
  const week = weekOfDate(x.db, x.school, date);
  const ctx = checkContext(x.db, x.school, year, date, allocationAt(x.db, year.id, asOfDate(year, x.today)));
  return {
    x,
    rules: proxyRulesOf(x.db, x.school),
    book,
    layouts,
    day,
    week,
    away,
    maxPeriodsPerDay: timetableRulesOf(x.db, x.school.id).rules.maxPerDay,
    busyElsewhere: (staffId, start, end) => ctx.busyElsewhere(staffId, day, week ?? 'both', start, end),
  };
}

const overlapsTime = (a: { start: number; end: number }, b: { start: number; end: number }): boolean => a.start < b.end && b.start < a.end;

/** Does the person have a class, another proxy or a duty at the time of this need? */
export function clashOf(c: CandCtx, st: StaffRecord, need: Need): boolean {
  const own = c.book.ofStaff(st.id).some((cell) => cell.day === c.day && weekMatches(cell.week, c.week) && overlapsTime(cell, { start: need.startMin, end: need.endMin }));
  if (own) return true;
  const other = c.x.db.substitutions.some(
    (r) => r.schoolId === c.x.school.id && r.date === need.date && r.status !== 'Removed' && r.substituteId === st.id && r.cover === 'Teacher' && rowKey(r) !== need.key && overlapsTime({ start: toMinutes(r.start), end: toMinutes(r.end) }, { start: need.startMin, end: need.endMin }),
  );
  if (other) return true;
  return c.x.db.onDutyEntries.some((e: OnDutyEntryRecord) => e.schoolId === c.x.school.id && e.staffId === st.id && !e.removedAt && e.from <= need.date && need.date <= e.to && (e.periods === 'day' || e.periods.includes(need.slot)));
}

export interface CandidateOut {
  list: CandidateDto[];
  unavailable: UnavailableDto[];
  /** Everything that passed the filters, ranked, before the limit of 6. */
  all: (CandidateDto & { breaches: LimitBreach[] })[];
}

export function candidatesFor(c: CandCtx, need: Need, includeOverLimit = true): CandidateOut {
  const { db, school } = c.x;
  const subjectName = need.subjectId ? (db.subjects.find((s) => s.id === need.subjectId)?.name ?? null) : null;
  const classTeacher = classTeachersOf(db, need.division.division, need.date).cls;
  const teachesDivision = new Set(c.book.ofDivision(need.division.division.id).map((cell) => cell.staffId));
  const unavailable: UnavailableDto[] = [];
  type Row = RankFacts & { st: StaffRecord; warnings: string[]; proxiesToday: number; reason: string };
  const rows: Row[] = [];
  for (const st of teachersOf(db, school.id)) {
    if (st.id === need.absent.id || c.away.has(st.id) || !expectedOn(st, need.date) || isExempt(db, school, st, need.date) || pendingLeaveOn(db, st, need.date)) continue;
    if (clashOf(c, st, need)) continue;
    const elsewhere = c.busyElsewhere(st.id, need.startMin, need.endMin);
    if (elsewhere) {
      unavailable.push({ staffId: st.id, name: staffName(db, st), reason: `Busy at ${elsewhere}` });
      continue;
    }
    const counts = proxyCounts(db, school.id, st.id, need.date, need.key);
    const own = c.book.ofStaff(st.id).filter((cell) => cell.day === c.day && weekMatches(cell.week, c.week));
    const facts = { proxiesToday: counts.today, proxiesWeek: counts.week, periodsToday: own.length, maxPeriodsPerDay: c.maxPeriodsPerDay };
    if (exceedsPeriodsPerDay(facts)) continue;
    const breaches = limitBreaches(facts, c.rules);
    if (!includeOverLimit && breaches.length > 0) continue;
    const rank: RankFacts = {
      staffId: st.id,
      code: st.id,
      sameSubject: !!need.subjectId && canTeach(st, need.subjectId),
      knowsClass: classTeacher?.id === st.id ? 2 : teachesDivision.has(st.id) ? 1 : 0,
      periodsToday: own.length,
      proxiesWeek: counts.week,
      proxiesMonth: counts.month,
      breaches,
    };
    const warnings: string[] = [];
    const layout = c.layouts.get(classGroupOf(need.division.cls.key) ?? 'primary');
    const teaching = (layout?.days.find((d) => d.day === c.day)?.slots ?? []).filter((s) => isTeachingSlot(s.type));
    const indexOf = (label: string): number => teaching.findIndex((s) => s.label === label);
    const mine = [...own.map((cell) => indexOf(cell.slot)), ...db.substitutions.filter((r) => r.schoolId === school.id && r.date === need.date && r.status !== 'Removed' && r.substituteId === st.id && r.cover === 'Teacher').map((r) => indexOf(r.slot))].filter((i) => i >= 0);
    if (need.index >= 0 && longestRun(mine, need.index) >= IN_ROW_WARN) warnings.push(`Would teach ${longestRun(mine, need.index)} periods in a row`);
    rows.push({ ...rank, st, warnings, proxiesToday: counts.today, reason: reasonText(rank, subjectName) });
  }
  const ranked = rankCandidates(rows);
  const firstClean = ranked.findIndex((r) => r.breaches.length === 0);
  const all = ranked.map((r, i) => ({
    staffId: r.st.id,
    name: staffName(db, r.st),
    code: r.st.id,
    designation: designationName(db, r.st),
    department: departmentOfId(db, r.st.departmentId)?.name ?? '',
    reason: r.reason,
    warnings: r.warnings,
    needsOverride: r.breaches.length > 0,
    overrideText: r.breaches.length > 0 ? r.breaches.map((b) => breachText(b, c.rules)).join('. ') : null,
    starred: i === firstClean && firstClean >= 0,
    periodsToday: r.periodsToday,
    proxiesToday: r.proxiesToday,
    proxiesWeek: r.proxiesWeek,
    proxiesMonth: r.proxiesMonth,
    breaches: r.breaches,
  }));
  return { list: all.slice(0, CANDIDATE_LIMIT).map(({ breaches: _b, ...rest }) => rest), unavailable, all };
}

/* ---------- assign, change, remove, release ---------- */

const reqNo = (n: number): string => `REQ-${String(n).padStart(4, '0')}`;
export { reqNo };

const dayText = (date: string): string => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const needText = (n: Pick<Need, 'division' | 'slot' | 'start' | 'end' | 'date'>): string =>
  `${n.division.label} ${n.slot === DAY_SLOT ? 'whole day' : n.slot}, ${n.start} to ${n.end} on ${dayText(n.date)}`;

/** The staff attendance month of this date is closed, so no proxy can change on it. */
export function isDayLocked(x: SubX, date: string): boolean {
  const set = settingsOf(x.db, x.school, x.today);
  return lockedOn(x.db, x.school.id, date, x.today, set.facts.closeCutoffDay);
}

export function assertNotLocked(x: SubX, date: string): void {
  if (isDayLocked(x, date)) throw new HttpError(409, 'MONTH_LOCKED', 'This month is closed. Ask HR to reopen it.');
}

/** The need for a key as it is today, or a refusal: the period may have stopped needing cover. */
export function needFor(x: SubX, key: string, date: string): { need: Need; derived: Derived } {
  const derived = refreshRows(x, date);
  const need = derived.needs.find((n) => n.key === key);
  if (!need) throw new HttpError(409, 'NOT_AWAY', 'This period does not need cover any more. The board has been refreshed.');
  return { need, derived };
}

function makeRow(x: SubX, need: Need, by: PersonRecord): SubstitutionRecord {
  const rules = proxyRulesOf(x.db, x.school);
  const row: SubstitutionRecord = {
    id: id('sub'),
    schoolId: x.school.id,
    date: need.date,
    divisionId: need.division.division.id,
    slot: need.slot,
    start: need.start,
    end: need.end,
    subjectId: need.subjectId,
    ...(need.blockId ? { blockId: need.blockId } : {}),
    absentStaffId: need.absent.id,
    source: need.info.source,
    cover: 'Teacher',
    substituteId: null,
    status: 'Assigned',
    late: need.date === x.today && istMinutes(x.now) >= need.startMin,
    notifiedAt: null,
    revisedAt: null,
    ratePaise: 0,
    by: by.name,
    at: x.now,
  };
  row.ratePaise = rules.allowanceMode === 'per_proxy' ? rules.rate * 100 : 0;
  x.db.substitutions.push(row);
  return row;
}

export interface AssignInputRec {
  key: string;
  substituteId: string;
  overrideReason?: string;
  confirm?: boolean;
  by: PersonRecord;
}

export function assignTeacher(x: SubX, i: AssignInputRec): SubstitutionRecord {
  const { db } = x;
  const parsed = i.key.split('|');
  const date = parsed[0] ?? '';
  assertNotLocked(x, date);
  const { need, derived } = needFor(x, i.key, date);
  const st = db.staff.find((s) => s.id === i.substituteId && s.schoolId === x.school.id);
  if (!st || !isTeaching(db, st)) throw new HttpError(409, 'NOT_TEACHER', 'Only a teaching staff member can take a proxy.');
  if (isExempt(db, x.school, st, date)) throw new HttpError(409, 'EXEMPT', `${staffName(db, st)} is exempt from proxies.`);
  if (derived.away.has(st.id)) throw new HttpError(409, 'NOT_AWAY', `${staffName(db, st)} is away on ${dayText(date)}.`);
  const existing = liveRowFor(db, x.school.id, i.key);
  if (existing && existing.substituteId === st.id && existing.cover === 'Teacher') throw new HttpError(409, 'ALREADY_ASSIGNED', `${staffName(db, st)} already covers this period.`);
  if (existing && !i.confirm) throw new HttpError(409, 'CONFIRM_REPLACE', `${personNameOf(db, existing.substituteId) ?? 'Someone'} covers this period now. Confirm to change it.`);
  const c = candidateCtx(x, date, derived.away);
  if (!c) throw new HttpError(409, 'NOT_AWAY', 'This day has no timetable.');
  const found = candidatesFor(c, need).all.find((k) => k.staffId === st.id);
  if (!found) throw new HttpError(409, 'CANDIDATE_BUSY', `${staffName(db, st)} is busy at that time. The list has been refreshed.`);
  if (found.needsOverride) {
    const reason = (i.overrideReason ?? '').trim();
    if (reason.length < 10 || reason.length > 200) throw new HttpError(409, 'OVER_LIMIT', `${found.overrideText ?? 'A limit would be passed'}. Give a reason of 10 to 200 characters to go ahead.`, { fields: { overrideReason: 'Give a reason of 10 to 200 characters' } });
  }
  const hadSubstitute = existing?.substituteId ?? null;
  const row = existing ?? makeRow(x, need, i.by);
  row.cover = 'Teacher';
  row.substituteId = st.id;
  delete row.receivingDivisionId;
  delete row.cannotTake;
  delete row.attention;
  row.status = 'Assigned';
  if (found.needsOverride) row.overrideReason = (i.overrideReason ?? '').trim();
  else delete row.overrideReason;
  row.by = i.by.name;
  row.notifiedAt = x.now;
  row.late = date === x.today && istMinutes(x.now) >= need.startMin;
  if (existing) row.revisedAt = x.now;
  tell(db, st.personId, `Proxy: ${needText(need)}, for ${staffName(db, need.absent)}.`);
  if (hadSubstitute && hadSubstitute !== st.id) {
    const prev = db.staff.find((s) => s.id === hadSubstitute);
    if (prev) tell(db, prev.personId, `Proxy removed: ${needText(need)}.`);
  }
  logEvent(existing ? 'proxy_changed' : 'proxy_assigned', `${needText(need)} to ${st.id}${found.needsOverride ? ' (limit overridden)' : ''}`, i.by.id);
  return row;
}

export interface AutoOutcome {
  assigned: number;
  noTeacher: number;
  skipped: number;
  details: string[];
}

/** Auto-assign (R53): the first suggestion of each open period, never past a limit, never a whole-day need. */
export function autoAssign(x: SubX, date: string, by: PersonRecord, keys: string[] | undefined, allowed: (n: Need) => boolean): AutoOutcome {
  assertNotLocked(x, date);
  const out: AutoOutcome = { assigned: 0, noTeacher: 0, skipped: 0, details: [] };
  let derived = refreshRows(x, date);
  const open = derived.needs.filter((n) => !liveRowFor(x.db, x.school.id, n.key) && (!keys || keys.includes(n.key)) && allowed(n));
  for (const n of open) {
    if (n.wholeDay) {
      out.skipped++;
      out.details.push(`${n.division.label} whole day: pick a teacher yourself.`);
      continue;
    }
    derived = deriveNeeds(x, date);
    const c = candidateCtx(x, date, derived.away);
    const pick = c ? candidatesFor(c, n, false).all[0] : undefined;
    if (!pick) {
      out.noTeacher++;
      out.details.push(`${n.division.label} ${n.slot}: no teacher is free.`);
      continue;
    }
    assignTeacher(x, { key: n.key, substituteId: pick.staffId, by });
    out.assigned++;
  }
  return out;
}

export function removeRow(x: SubX, row: SubstitutionRecord, reason: string, by: PersonRecord, tellReason = false): void {
  assertNotLocked(x, row.date);
  row.status = 'Removed';
  row.removedAt = x.now;
  row.removedBy = by.name;
  row.removeReason = reason;
  const st = row.substituteId ? x.db.staff.find((s) => s.id === row.substituteId) : undefined;
  const view = { division: { label: divisionLabelOf(x.db, row.divisionId) }, slot: row.slot, start: row.start, end: row.end, date: row.date };
  if (st) tell(x.db, st.personId, `Proxy removed: ${needText(view as Need)}.${tellReason ? ` ${reason}` : ''}`);
  logEvent('proxy_removed', `${needText(view as Need)}: ${reason}`, by.id);
}

export function divisionLabelOf(db: MockDb, divisionId: string): string {
  const d = db.divisions.find((x) => x.id === divisionId);
  const cls = d ? db.classes.find((k) => k.id === d.classId) : undefined;
  if (!d || !cls) return divisionId;
  const infos = divisionsOf(db, d.yearId);
  return infos.find((i) => i.division.id === divisionId)?.label ?? d.name;
}

/** Releases every proxy of an absent teacher on a date (the teacher arrived, or the leave was cancelled). */
export function releaseAll(x: SubX, date: string, staffId: string, by: PersonRecord, allowed: (r: SubstitutionRecord) => boolean, note?: string): number {
  let n = 0;
  for (const r of rowsOn(x.db, x.school.id, date)) {
    if (r.absentStaffId !== staffId || !allowed(r)) continue;
    removeRow(x, r, note || (r.attention ?? 'Released'), by, !!note);
    n++;
  }
  return n;
}

export function cannotTake(x: SubX, row: SubstitutionRecord, reason: CannotTakeReason, text: string | undefined): void {
  row.cannotTake = { reason, ...(text ? { text } : {}), at: x.now };
  row.status = 'Needs attention';
  row.attention = `Cannot take: ${reason === 'Other' && text ? text : reason}`;
  const st = row.substituteId ? x.db.staff.find((s) => s.id === row.substituteId) : undefined;
  const info = x.db.divisions.find((d) => d.id === row.divisionId);
  const cls = info ? x.db.classes.find((k) => k.id === info.classId) : undefined;
  const view = { division: { label: divisionLabelOf(x.db, row.divisionId) }, slot: row.slot, start: row.start, end: row.end, date: row.date };
  for (const p of managerPeople(x.db, x.school, x.today, cls?.key)) tell(x.db, p, `${st ? staffName(x.db, st) : 'A substitute'} cannot take ${needText(view as Need)}: ${row.attention.replace('Cannot take: ', '')}. Pick someone else.`);
  logEvent('proxy_cannot_take', `${needText(view as Need)}: ${reason}`, st?.personId ?? '');
}

export type { CoverType };

/** School days from a date to the end of a leave (R57): a leave over the threshold tags allocation seats and board cards. */
export function schoolDaysUntil(x: SubX, from: string, until: string): number {
  return eachDate(from, until).filter((d) => calendarKind(x.db, x.school.id, d).kind === 'working').length;
}

export const isLongLeave = (x: SubX, from: string, until: string | null): boolean => !!until && schoolDaysUntil(x, from, until) > proxyRulesOf(x.db, x.school).longLeaveDays;

/** The last day of an approved long leave that covers today, or null (the "On leave until" tag on allocation seats, R57). */
export function longLeaveUntil(db: MockDb, schoolId: string, staffId: string, today: string): string | null {
  const school = db.schools.find((s) => s.id === schoolId);
  if (!school) return null;
  let until: string | null = null;
  for (const a of db.leaveApplications) {
    if (a.staffId !== staffId || a.status !== 'Approved' || a.from > today || (a.endedOn ?? a.to) < today) continue;
    const end = a.endedOn ?? a.to;
    if (!until || end > until) until = end;
  }
  return until && isLongLeave({ db, school, now: 0, today }, today, until) ? until : null;
}

/** Proxies a teacher takes in the week of a date (Monday to Saturday), for the By-teacher timetable view. */
export function proxiesInWeek(db: MockDb, schoolId: string, staffId: string, date: string): SubstitutionRecord[] {
  const week = new Set(weekDatesOf(date));
  return db.substitutions
    .filter((r) => r.schoolId === schoolId && r.substituteId === staffId && r.cover === 'Teacher' && r.status !== 'Removed' && week.has(r.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}
