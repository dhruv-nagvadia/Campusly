import type {
  CheckRunResultDto,
  CheckRowRefDto,
  ChoiceDto,
  CoverageReportDto,
  CoverageTotalDto,
  ExportResultDto,
  HomeNowDto,
  NoTeacherRowDto,
  ProgressBoardDto,
  ProgressClassChipDto,
  ProgressFilterOptionsDto,
  ProgressRowDto,
  ProgressStatusFilter,
  ReportExportInputDto,
  SyllabusAlertDto,
  SyllabusAlertKind,
  SyllabusAlertListDto,
  SyllabusCheckDto,
  SyllabusHomeDto,
  SyllabusRunDto,
  TrustSyllabusDto,
  TrustSyllabusSchoolDto,
} from '@/api/dto/syllabusProgress';
import { classIndex, scopeCovers, type ClassKey } from '@/domain/school';
import { plural, SECTION_LABELS, sectionOf, TRUSTEE_READ } from '@/domain/syllabus';
import {
  ALERT_KINDS,
  ALERT_ROLE_LABELS,
  checkIsDue,
  chipLabel,
  coverageCsv,
  lagAlertDue,
  PROGRESS_TEXTS,
  tilesOf,
  type LastAlert,
} from '@/domain/syllabusProgress';
import { id } from '@/lib/ids';
import { principalPersonOf, tellStaff } from './attendanceNotify';
import type { AcademicYearRecord, MockDb, SchoolRecord, SyllabusAlertRecord, SyllabusRunRecord } from './db';
import { badRequest, forbidden } from './http';
import { checkPlans, homePlans, releasePlanAlerts } from './lessonPlanService';
import { countFor, countOfSchool } from './lessonPlanViews';
import { logEvent } from './services';
import { calendarKind } from './staffAttendanceService';
import { canBuildClass, isBuilderRole, isPrincipal, isTrustee, scopeLineOf, type SylX } from './syllabusAccess';
import { classLabelOf, classSlots, divisionLabelOfRec, streamLabelOf, syllabusOfSlot, teacherOf, workYear } from './syllabusCore';
import { settingsOf } from './syllabusPlanService';
import { divisionChapters, figuresOfChapters, publishedDivisionSubjects, type DivisionFigures, type DivSubject } from './syllabusProgressCore';
import { asOfOf, figuresDto } from './syllabusProgressService';
import { statusError, subjectNameOf } from './syllabusService';

/**
 * Flow 14c-2: progress by class and subject (c8), the coverage report and its exports (c10), lag alerts and the daily check (R30), the Home
 * cards and the Trust overview (c15). Teacher cards, ticks and the detail page are in syllabusProgressService.ts.
 */

const NOT_A_READER = 'Your role cannot open syllabus progress.';
const ONLY_PRINCIPAL_RUNS = 'Only the Principal or the Vice Principal runs the check.';
const NO_YEAR_LINE = 'There is no academic year yet. Set one up first.';
const DAY_MS = 86_400_000;

/* ---------- the rows of a school ---------- */

interface RowData {
  ds: DivSubject;
  teacher: { id: string; name: string; personId: string };
  figures: DivisionFigures;
  away: boolean;
}

interface NoTeacherData {
  ds: DivSubject;
  chapters: number;
  dated: number;
}

interface Collected {
  rows: RowData[];
  noTeacher: NoTeacherData[];
}

/** Approved leave of the staff member covers the date (a half day counts: the alert is not sent on a day the teacher is away). */
function awayOn(db: MockDb, staffId: string, date: string): boolean {
  return db.leaveApplications.some((a) => a.staffId === staffId && a.status === 'Approved' && a.from <= date && (a.endedOn ?? a.to) >= date && a.parts.some((p) => p.from <= date && p.to >= date));
}

/** Every division-subject of the year with a Published syllabus, split into rows with a teacher and the "No teacher allotted" list (R16). */
function collect(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, asOf: string, today: string): Collected {
  const rows: RowData[] = [];
  const noTeacher: NoTeacherData[] = [];
  for (const ds of publishedDivisionSubjects(db, school.id, year.id)) {
    const list = divisionChapters(db, ds.syl, ds.division.id, ds.subjectId, asOf);
    const teacher = teacherOf(db, ds.division.id, ds.subjectId, today);
    const figures = figuresOfChapters(list, asOf);
    if (!teacher) {
      noTeacher.push({ ds, chapters: figures.figures.chaptersActive, dated: figures.figures.datedChapters });
      continue;
    }
    rows.push({ ds, teacher, figures, away: awayOn(db, teacher.id, today) });
  }
  return { rows, noTeacher };
}

const byOrder = (a: { ds: DivSubject }, b: { ds: DivSubject }, db: MockDb): number =>
  classIndex(a.ds.cls.key) - classIndex(b.ds.cls.key) ||
  divisionLabelOfRec(db, a.ds.division).localeCompare(divisionLabelOfRec(db, b.ds.division)) ||
  subjectNameOf(db, a.ds.subjectId).localeCompare(subjectNameOf(db, b.ds.subjectId));

/** Who may read the board, the report, alerts and the check: the builders (scope applies) and the Trustees (read only). */
function readerGate(x: SylX): void {
  if (!isTrustee(x.acc) && !isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_READER);
}

const inScopeOf = (x: SylX, key: ClassKey): boolean => isTrustee(x.acc) || canBuildClass(x.acc, key);

function yearOrFail(x: SylX): AcademicYearRecord {
  const year = workYear(x.db, x.school.id);
  if (!year) throw statusError(404, 'NO_YEAR', NO_YEAR_LINE);
  return year;
}

const rowDto = (x: SylX, r: RowData, asOf: string): ProgressRowDto => ({
  divisionId: r.ds.division.id,
  divisionLabel: divisionLabelOfRec(x.db, r.ds.division),
  classId: r.ds.cls.id,
  classLabel: classLabelOf(r.ds.cls),
  groupId: sectionOf(r.ds.cls.key),
  subjectId: r.ds.subjectId,
  subjectName: subjectNameOf(x.db, r.ds.subjectId),
  stream: r.ds.stream,
  streamLabel: streamLabelOf(r.ds.cls, r.ds.stream),
  teacher: { id: r.teacher.id, name: r.teacher.name },
  teacherAway: r.away,
  figures: figuresDto(r.figures, asOf),
});

const noTeacherDto = (x: SylX, n: NoTeacherData): NoTeacherRowDto => ({
  divisionId: n.ds.division.id,
  divisionLabel: divisionLabelOfRec(x.db, n.ds.division),
  classId: n.ds.cls.id,
  classLabel: classLabelOf(n.ds.cls),
  subjectId: n.ds.subjectId,
  subjectName: subjectNameOf(x.db, n.ds.subjectId),
  stream: n.ds.stream,
  streamLabel: streamLabelOf(n.ds.cls, n.ds.stream),
  chapters: n.chapters,
  datedChapters: n.dated,
});

/* ---------- filters ---------- */

export interface BoardQuery {
  classId?: string | undefined;
  divisionId?: string | undefined;
  subjectId?: string | undefined;
  teacherId?: string | undefined;
  status?: string | undefined;
  asOf?: string | undefined;
}

const STATUS_FILTERS: readonly ProgressStatusFilter[] = ['all', 'behind', 'one_behind', 'on_track', 'ahead', 'no_plan'];

function statusFilterOf(raw: string | undefined): ProgressStatusFilter {
  if (raw === undefined || raw === '') return 'all';
  if (!(STATUS_FILTERS as readonly string[]).includes(raw)) throw badRequest('VALIDATION_ERROR', 'Choose a status from the list.', { status: 'Choose a status from the list' });
  return raw as ProgressStatusFilter;
}

interface Scoped {
  year: AcademicYearRecord;
  asOf: string;
  status: ProgressStatusFilter;
  all: Collected;
  /** After the class, division, subject and teacher filters but before the status filter. */
  rows: RowData[];
  noTeacher: NoTeacherData[];
  filtered: RowData[];
}

const choiceSort = (a: ChoiceDto, b: ChoiceDto): number => a.label.localeCompare(b.label);

/** The rows the caller may see, with the filters of the board and the report applied. */
function scoped(x: SylX, q: BoardQuery): Scoped {
  readerGate(x);
  const year = yearOrFail(x);
  const asOf = asOfOf(q.asOf, x.today, year.start);
  const status = statusFilterOf(q.status);
  const everything = collect(x.db, x.school, year, asOf, x.today);
  const all: Collected = {
    rows: everything.rows.filter((r) => inScopeOf(x, r.ds.cls.key)).sort((a, b) => byOrder(a, b, x.db)),
    noTeacher: everything.noTeacher.filter((n) => inScopeOf(x, n.ds.cls.key)).sort((a, b) => byOrder(a, b, x.db)),
  };
  const match = (ds: DivSubject): boolean => (!q.classId || ds.cls.id === q.classId) && (!q.divisionId || ds.division.id === q.divisionId) && (!q.subjectId || ds.subjectId === q.subjectId);
  const rows = all.rows.filter((r) => match(r.ds) && (!q.teacherId || r.teacher.id === q.teacherId));
  const noTeacher = q.teacherId || (status !== 'all') ? [] : all.noTeacher.filter((n) => match(n.ds));
  const filtered = rows.filter((r) => status === 'all' || r.figures.figures.status === status);
  return { year, asOf, status, all, rows, noTeacher, filtered };
}

function filterOptions(x: SylX, all: Collected): ProgressFilterOptionsDto {
  const present = new Set([...all.rows, ...all.noTeacher].map((r) => sectionOf(r.ds.cls.key)));
  const groups = (Object.keys(SECTION_LABELS) as (keyof typeof SECTION_LABELS)[]).filter((k) => present.has(k)).map((k) => ({ id: k, label: SECTION_LABELS[k] }));
  const classes = new Map<string, ChoiceDto>();
  const subjects = new Map<string, ChoiceDto>();
  const teachers = new Map<string, ChoiceDto>();
  for (const r of [...all.rows, ...all.noTeacher]) {
    classes.set(r.ds.cls.id, { id: r.ds.cls.id, label: classLabelOf(r.ds.cls) });
    subjects.set(r.ds.subjectId, { id: r.ds.subjectId, label: subjectNameOf(x.db, r.ds.subjectId) });
  }
  for (const r of all.rows) teachers.set(r.teacher.id, { id: r.teacher.id, label: r.teacher.name });
  return {
    groups,
    classes: [...classes.values()].sort((a, b) => classIndexOfLabel(x.db, a.id) - classIndexOfLabel(x.db, b.id)),
    subjects: [...subjects.values()].sort(choiceSort),
    teachers: [...teachers.values()].sort(choiceSort),
  };
}

const classIndexOfLabel = (db: MockDb, classId: string): number => {
  const key = db.classes.find((c) => c.id === classId)?.key;
  return key ? classIndex(key) : 99;
};

const chipsOf = (x: SylX, rows: readonly RowData[]): ProgressClassChipDto[] => {
  const out = new Map<string, ProgressClassChipDto>();
  for (const r of rows) {
    const chip = out.get(r.ds.cls.id) ?? { classId: r.ds.cls.id, classLabel: classLabelOf(r.ds.cls), groupId: sectionOf(r.ds.cls.key), behind: 0, rows: 0, label: '' };
    chip.rows += 1;
    if (r.figures.figures.status === 'behind') chip.behind += 1;
    chip.label = chipLabel(chip.behind);
    out.set(r.ds.cls.id, chip);
  }
  return [...out.values()].sort((a, b) => classIndexOfLabel(x.db, a.classId) - classIndexOfLabel(x.db, b.classId));
};

const lastRunOf = (db: MockDb, schoolId: string): SyllabusRunRecord | undefined =>
  db.syllabusRuns.filter((r) => r.schoolId === schoolId).sort((a, b) => b.runAt - a.runAt)[0];

/** The plan reminders and notices of the run's date are counted from the alert rows (14c-3), so a notice released at 18:00 raises the count of the 16:00 run. */
function planCountsOf(db: MockDb, r: Pick<SyllabusRunRecord, 'schoolId' | 'date'>): { reminders: number; notSubmitted: number } {
  let reminders = 0;
  let notSubmitted = 0;
  for (const a of db.syllabusAlerts) {
    if (a.schoolId !== r.schoolId || a.date !== r.date) continue;
    if (a.kind === 'plan_reminder_1' || a.kind === 'plan_reminder_2') reminders += 1;
    else if (a.kind === 'plan_not_submitted') notSubmitted += 1;
  }
  return { reminders, notSubmitted };
}

const runDto = (db: MockDb, r: SyllabusRunRecord): SyllabusRunDto => ({
  id: r.id,
  date: r.date,
  runAt: r.runAt,
  triggeredBy: r.triggeredBy,
  triggeredByName: r.triggeredByName,
  rowsChecked: r.rowsChecked,
  behind: r.behind,
  alertsSent: r.alertsSent,
  summariesSent: r.summariesSent,
  remindersSent: planCountsOf(db, r).reminders,
  notSubmittedSent: planCountsOf(db, r).notSubmitted,
  noTeacher: r.noTeacher.map((n): CheckRowRefDto => ({ ...n })),
  noPlan: r.noPlan.map((n): CheckRowRefDto => ({ ...n })),
});

/* ---------- c8: the board ---------- */

export function boardView(x: SylX, q: BoardQuery): ProgressBoardDto {
  readerGate(x);
  releaseDueCheck(x);
  releasePlanAlerts(x);
  const s = scoped(x, q);
  const sorted = [...s.filtered].sort((a, b) => b.figures.figures.lag - a.figures.figures.lag || byOrder(a, b, x.db));
  // Class chips stay visible while a class is chosen: they ignore the class and division filter.
  const chipRows = s.all.rows.filter((r) => (!q.subjectId || r.ds.subjectId === q.subjectId) && (!q.teacherId || r.teacher.id === q.teacherId) && (s.status === 'all' || r.figures.figures.status === s.status));
  const tiles = tilesOf(s.filtered.map((r) => r.figures.figures));
  const workingDay = calendarKind(x.db, x.school.id, x.today).kind === 'working';
  const canRun = (isPrincipal(x.acc) || x.acc.role === 'vice_principal') && !isTrustee(x.acc) && !x.lock && workingDay;
  const last = lastRunOf(x.db, x.school.id);
  return {
    yearId: s.year.id,
    yearLabel: s.year.name,
    yearStatus: s.year.status,
    today: x.today,
    asOf: s.asOf,
    yearStart: s.year.start,
    tiles: { ...tiles, noTeacher: s.noTeacher.length, lessonPlans: countFor(x, x.acc) },
    classChips: chipsOf(x, chipRows),
    rows: sorted.map((r) => rowDto(x, r, s.asOf)),
    noTeacher: s.noTeacher.map((n) => noTeacherDto(x, n)),
    filters: filterOptions(x, s.all),
    scopeLine: scopeLineOf(x.acc),
    lastCheck: last ? runDto(x.db, last) : null,
    can: { export: true, runCheck: canRun },
    readOnlyReason: isTrustee(x.acc) ? TRUSTEE_READ : null,
  };
}

/* ---------- c10: the coverage report ---------- */

function totalOf(label: string, classId: string | null, rows: readonly RowData[]): CoverageTotalDto {
  const t = tilesOf(rows.map((r) => r.figures.figures));
  return {
    classId,
    label,
    rows: rows.length,
    chaptersDone: t.covered.done,
    chaptersActive: t.covered.active,
    percent: t.covered.percent,
    plannedByToday: t.planned.planned,
    plannedPercent: t.planned.percent,
    behind: t.behind,
  };
}

function filterLines(x: SylX, q: BoardQuery, status: ProgressStatusFilter): string[] {
  const out: string[] = [];
  const cls = q.classId ? x.db.classes.find((c) => c.id === q.classId) : undefined;
  if (cls) out.push(classLabelOf(cls));
  const division = q.divisionId ? x.db.divisions.find((d) => d.id === q.divisionId) : undefined;
  if (division) out.push(`Division ${divisionLabelOfRec(x.db, division)}`);
  if (q.subjectId) out.push(subjectNameOf(x.db, q.subjectId));
  const teacher = q.teacherId ? x.db.staff.find((s) => s.id === q.teacherId) : undefined;
  if (teacher) out.push(`Teacher ${x.db.people.find((p) => p.id === teacher.personId)?.name ?? teacher.id}`);
  const labels: Record<ProgressStatusFilter, string> = { all: '', behind: 'Behind by 2 or more', one_behind: '1 behind', on_track: 'On track', ahead: 'Ahead', no_plan: 'No plan' };
  if (status !== 'all') out.push(labels[status]);
  return out;
}

export function reportView(x: SylX, q: BoardQuery): CoverageReportDto {
  readerGate(x);
  releaseDueCheck(x);
  const s = scoped(x, q);
  const rows = [...s.filtered].sort((a, b) => byOrder(a, b, x.db));
  return {
    schoolName: x.school.name,
    yearLabel: s.year.name,
    asOf: s.asOf,
    generatedAt: x.now,
    generatedBy: x.person.name,
    filterLines: filterLines(x, q, s.status),
    rows: rows.map((r) => rowDto(x, r, s.asOf)),
    classTotals: classTotals(rows),
    total: totalOf('Whole school', null, rows),
    noTeacher: s.noTeacher.map((n) => noTeacherDto(x, n)),
    filters: filterOptions(x, s.all),
    can: { export: true },
    readOnlyReason: x.lock ?? null,
  };
}

function classTotals(rows: readonly RowData[]): CoverageTotalDto[] {
  const byClass = new Map<string, RowData[]>();
  for (const r of rows) byClass.set(r.ds.cls.id, [...(byClass.get(r.ds.cls.id) ?? []), r]);
  return [...byClass.values()].map((list) => totalOf(classLabelOf((list[0] as RowData).ds.cls), (list[0] as RowData).ds.cls.id, list));
}

const currentOf = (r: RowData): string => {
  const now = r.figures.now;
  if (now) return `Chapter ${now.number} ${now.chapter.name}`;
  return r.figures.figures.stage === 'revision' ? 'Revision' : '';
};

export function exportReport(x: SylX, input: ReportExportInputDto): ExportResultDto {
  readerGate(x);
  if (input?.format !== 'csv' && input?.format !== 'print') throw badRequest('VALIDATION_ERROR', 'Choose csv or print.', { format: 'Choose csv or print' });
  const s = scoped(x, input);
  const rows = [...s.filtered].sort((a, b) => byOrder(a, b, x.db));
  logEvent(input.format === 'csv' ? 'syllabus_report_exported' : 'syllabus_report_printed', `Coverage report as of ${s.asOf}, ${rows.length} rows, by ${x.person.name}`, x.person.id);
  const fileName = `syllabus-coverage-${s.asOf}.csv`;
  if (input.format === 'print') return { fileName, csv: null, message: 'Print sheet logged.' };
  const totals = [...classTotals(rows), totalOf('Whole school', null, rows)].map((t) => ({ label: t.label, done: t.chaptersDone, active: t.chaptersActive, percent: t.percent, planned: t.plannedByToday, plannedPercent: t.plannedPercent, behind: t.behind }));
  const csv = coverageCsv(
    rows.map((r) => {
      const f = r.figures.figures;
      return {
        classLabel: classLabelOf(r.ds.cls),
        divisionLabel: divisionLabelOfRec(x.db, r.ds.division),
        subjectName: subjectNameOf(x.db, r.ds.subjectId),
        teacher: r.teacher.name,
        done: f.chaptersDone,
        active: f.chaptersActive,
        percent: f.percent,
        plannedByToday: f.plannedByToday,
        plannedPercent: f.plannedPercent,
        lag: f.lag,
        statusLabel: r.away ? `${f.statusLabel} (teacher away)` : f.statusLabel,
        current: currentOf(r),
      };
    }),
    totals,
  );
  return { fileName, csv, message: `Report exported. ${plural(rows.length, 'row', 'rows')}.` };
}

/* ---------- the daily check (R30) ---------- */

const activeLeaders = (db: MockDb, schoolId: string, today: string) => db.leaders.filter((l) => l.schoolId === schoolId && l.since <= today && (!l.until || l.until > today));

/** The Principal, or the Vice Principal when the school has none. */
function principalLevelPeople(db: MockDb, school: SchoolRecord, today: string): string[] {
  const p = principalPersonOf(db, school.id);
  if (p) return [p.id];
  return [...new Set(activeLeaders(db, school.id, today).filter((l) => l.role === 'vice_principal').map((l) => l.personId))];
}

function lastAlertOf(db: MockDb, schoolId: string, kind: SyllabusAlertKind, divisionId: string, subjectId: string, personId: string, date: string): LastAlert | null {
  const prior = db.syllabusAlerts
    .filter((a) => a.schoolId === schoolId && a.kind === kind && a.divisionId === divisionId && a.subjectId === subjectId && a.personId === personId && a.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.queuedAt - a.queuedAt)[0];
  return prior && prior.lag !== null ? { lag: prior.lag, date: prior.date } : null;
}

function queueAlert(x: SylX, a: Omit<SyllabusAlertRecord, 'id' | 'schoolId' | 'queuedAt' | 'sentAt'>): boolean {
  const same = x.db.syllabusAlerts.some((r) => r.schoolId === x.school.id && r.kind === a.kind && r.date === a.date && r.divisionId === a.divisionId && r.subjectId === a.subjectId && r.personId === a.personId);
  if (same) return false;
  const person = x.db.people.find((p) => p.id === a.personId);
  x.db.syllabusAlerts.push({ ...a, id: id('sya'), schoolId: x.school.id, queuedAt: x.now, sentAt: person && person.mobile ? x.now : null });
  tellStaff(person, a.message);
  return true;
}

/** One run of the check for `x.today` (also used by the demo seed to make the run of the previous teaching day). */
export function runCheck(x: SylX, year: AcademicYearRecord, trigger: 'system' | 'person'): SyllabusRunRecord {
  const { db, school } = x;
  const settings = settingsOf(db, school.id, year).settings;
  const { rows, noTeacher } = collect(db, school, year, x.today, x.today);
  let behind = 0;
  let checked = 0;
  let alerts = 0;
  const noPlan: SyllabusRunRecord['noPlan'] = [];
  const lagRows: RowData[] = [];
  const ref = (ds: DivSubject) => ({ divisionLabel: divisionLabelOfRec(db, ds.division), classLabel: classLabelOf(ds.cls), subjectName: subjectNameOf(db, ds.subjectId) });
  for (const r of rows) {
    const f = r.figures.figures;
    if (f.status === 'no_plan') {
      noPlan.push(ref(r.ds));
      continue;
    }
    checked += 1;
    if (f.lag >= 2) {
      behind += 1;
      lagRows.push(r);
    }
    const label = divisionLabelOfRec(db, r.ds.division);
    const subject = subjectNameOf(db, r.ds.subjectId);
    const dId = r.ds.division.id;
    if (!r.away && lagAlertDue(f.lag, settings.teacherLagLevel, lastAlertOf(db, school.id, 'teacher_lag', dId, r.ds.subjectId, r.teacher.personId, x.today), settings.alertRepeatDays, x.today)) {
      if (queueAlert(x, { kind: 'teacher_lag', date: x.today, divisionId: dId, subjectId: r.ds.subjectId, personId: r.teacher.personId, lag: f.lag, message: PROGRESS_TEXTS.teacherLag(label, subject, f.lag) })) alerts += 1;
    }
    for (const personId of principalLevelPeople(db, school, x.today)) {
      if (lagAlertDue(f.lag, settings.principalLagLevel, lastAlertOf(db, school.id, 'principal_lag', dId, r.ds.subjectId, personId, x.today), settings.alertRepeatDays, x.today)) {
        if (queueAlert(x, { kind: 'principal_lag', date: x.today, divisionId: dId, subjectId: r.ds.subjectId, personId, lag: f.lag, message: PROGRESS_TEXTS.principalLag(label, subject, f.lag) })) alerts += 1;
      }
    }
  }
  let summaries = 0;
  const seen = new Set<string>();
  for (const l of activeLeaders(db, school.id, x.today)) {
    if ((l.role !== 'coordinator' && l.role !== 'section_head') || seen.has(l.personId)) continue;
    const mine = lagRows.filter((r) => scopeCovers(l.scope, r.ds.cls.key));
    if (mine.length === 0) continue;
    seen.add(l.personId);
    if (queueAlert(x, { kind: 'daily_summary', date: x.today, divisionId: null, subjectId: null, personId: l.personId, lag: mine.length, message: PROGRESS_TEXTS.summary(mine.length) })) summaries += 1;
  }
  const run: SyllabusRunRecord = {
    id: id('syr'),
    schoolId: school.id,
    date: x.today,
    runAt: x.now,
    triggeredBy: trigger,
    triggeredByName: trigger === 'system' ? 'System' : x.person.name,
    rowsChecked: checked,
    behind,
    alertsSent: alerts,
    summariesSent: summaries,
    remindersSent: 0,
    notSubmittedSent: 0,
    noTeacher: noTeacher.map((n) => ref(n.ds)),
    noPlan,
  };
  db.syllabusRuns.push(run);
  logEvent('syllabus_check_run', `Syllabus check for ${x.today}: ${plural(alerts, 'alert', 'alerts')}, ${plural(summaries, 'summary', 'summaries')} (${trigger})`, trigger === 'person' ? x.person.id : undefined);
  return run;
}

const ranToday = (db: MockDb, schoolId: string, today: string): SyllabusRunRecord | undefined => db.syllabusRuns.find((r) => r.schoolId === schoolId && r.date === today);

/** The check runs once per teaching day after `dailyCheckTime`: the first read of the board, the check, the alerts or Home after that time releases it. */
export function releaseDueCheck(x: SylX): SyllabusRunRecord | null {
  if (x.lock) return null;
  const year = workYear(x.db, x.school.id);
  if (!year || year.status === 'upcoming' || year.status === 'closed') return null;
  const settings = settingsOf(x.db, x.school.id, year).settings;
  const workingDay = calendarKind(x.db, x.school.id, x.today).kind === 'working';
  if (!checkIsDue(x.now, settings.dailyCheckTime, !!ranToday(x.db, x.school.id, x.today), workingDay)) return null;
  return runCheck(x, year, 'system');
}

export function checkView(x: SylX): SyllabusCheckDto {
  readerGate(x);
  releaseDueCheck(x);
  releasePlanAlerts(x);
  const year = yearOrFail(x);
  const settings = settingsOf(x.db, x.school.id, year).settings;
  const workingDay = calendarKind(x.db, x.school.id, x.today).kind === 'working';
  const runs = x.db.syllabusRuns.filter((r) => r.schoolId === x.school.id).sort((a, b) => b.runAt - a.runAt);
  const canRun = (isPrincipal(x.acc) || x.acc.role === 'vice_principal') && !isTrustee(x.acc) && !x.lock;
  const first = runs[0];
  return {
    today: x.today,
    checkTime: settings.dailyCheckTime,
    workingDay,
    dueNow: checkIsDue(x.now, settings.dailyCheckTime, !!ranToday(x.db, x.school.id, x.today), workingDay),
    lastRun: first ? runDto(x.db, first) : null,
    recent: runs.slice(0, 14).map((r) => runDto(x.db, r)),
    can: { run: canRun },
    readOnlyReason: canRun ? null : isTrustee(x.acc) ? TRUSTEE_READ : (x.lock ?? ONLY_PRINCIPAL_RUNS),
    lessonPlans: checkPlans(x),
  };
}

/** "Check done. 2 alerts and 5 reminders sent." (every kind that went out, in this order). */
function checkMessage(sent: { alerts: number; summaries: number; reminders: number; notSubmitted: number }): string {
  const parts: string[] = [];
  const lag = sent.alerts + sent.summaries;
  if (lag > 0) parts.push(plural(lag, 'alert', 'alerts'));
  if (sent.reminders > 0) parts.push(plural(sent.reminders, 'reminder', 'reminders'));
  if (sent.notSubmitted > 0) parts.push(plural(sent.notSubmitted, 'not-submitted notice', 'not-submitted notices'));
  if (parts.length === 0) return 'Check done. No new alerts.';
  const text = parts.length === 1 ? (parts[0] as string) : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] as string}`;
  return `Check done. ${text} sent.`;
}

export function runCheckNow(x: SylX): CheckRunResultDto {
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!isBuilderRole(x.acc) || !(isPrincipal(x.acc) || x.acc.role === 'vice_principal')) throw forbidden('NOT_ALLOWED', ONLY_PRINCIPAL_RUNS);
  const year = yearOrFail(x);
  if (x.lock) throw forbidden('SCHOOL_LOCKED', x.lock);
  const working = calendarKind(x.db, x.school.id, x.today).kind === 'working';
  const earlier = ranToday(x.db, x.school.id, x.today);
  // The lag part runs on teaching days, once a day; plan reminders and notices go whenever their time has come, a holiday included.
  const run = working && !earlier ? runCheck(x, year, 'person') : earlier;
  const plans = releasePlanAlerts(x);
  if (!run && plans.reminders + plans.notSubmitted === 0) throw statusError(409, 'NOT_WORKING_DAY', 'Today is not a teaching day. The check runs on teaching days.');
  const fresh = !!run && !earlier;
  const sent = { alerts: fresh && run ? run.alertsSent : 0, summaries: fresh && run ? run.summariesSent : 0, reminders: plans.reminders, notSubmitted: plans.notSubmitted };
  const counts = planCountsOf(x.db, { schoolId: x.school.id, date: x.today });
  const dto: SyllabusRunDto = run
    ? runDto(x.db, run)
    : { id: '', date: x.today, runAt: x.now, triggeredBy: 'person', triggeredByName: x.person.name, rowsChecked: 0, behind: 0, alertsSent: 0, summariesSent: 0, remindersSent: counts.reminders, notSubmittedSent: counts.notSubmitted, noTeacher: [], noPlan: [] };
  return { message: checkMessage(sent), run: dto, sent };
}

/* ---------- alerts ---------- */

const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

function roleLabelOf(db: MockDb, schoolId: string, personId: string, kind: SyllabusAlertKind, today: string, summary: boolean): string {
  if (kind === 'teacher_lag' || kind === 'plan_reminder_1' || kind === 'plan_reminder_2' || (kind === 'plan_not_submitted' && !summary)) return ALERT_ROLE_LABELS.teacher ?? 'Teacher';
  const leader = activeLeaders(db, schoolId, today).find((l) => l.personId === personId);
  const assignment = db.assignments.find((a) => a.schoolId === schoolId && a.personId === personId && (a.roleKey === 'principal' || a.roleKey === 'vice_principal'));
  const role = kind === 'principal_lag' ? (assignment?.roleKey ?? leader?.role) : (leader?.role ?? assignment?.roleKey);
  return (role && ALERT_ROLE_LABELS[role]) || 'Staff';
}

export function alertsView(x: SylX, q: { from?: string | undefined; to?: string | undefined; kind?: string | undefined; classId?: string | undefined }): SyllabusAlertListDto {
  readerGate(x);
  releaseDueCheck(x);
  releasePlanAlerts(x);
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const to = q.to === undefined || q.to === '' ? x.today : q.to;
  const from = q.from === undefined || q.from === '' ? addDays(to, -30) : q.from;
  if (!iso.test(to) || !iso.test(from)) throw badRequest('VALIDATION_ERROR', 'Choose a date.', { [iso.test(from) ? 'to' : 'from']: 'Choose a date' });
  if (from > to) throw badRequest('VALIDATION_ERROR', 'The start date is after the end date.', { from: 'The start date is after the end date' });
  if (q.kind && !(ALERT_KINDS as readonly string[]).includes(q.kind)) throw badRequest('VALIDATION_ERROR', 'Choose a kind from the list.', { kind: 'Choose a kind from the list' });
  const own = (a: SyllabusAlertRecord): boolean => {
    if (isTrustee(x.acc) || x.acc.scope?.kind === 'whole') return true;
    // A plan reminder or notice to a teacher belongs to the scope of the teacher's classes; a summary only to the person it went to.
    if (a.classKeys && a.classKeys.length > 0) return a.personId === x.person.id || a.classKeys.some((k) => canBuildClass(x.acc, k as ClassKey));
    if (a.divisionId === null) return a.personId === x.person.id;
    const cls = x.db.classes.find((c) => c.id === x.db.divisions.find((d) => d.id === a.divisionId)?.classId);
    return !!cls && canBuildClass(x.acc, cls.key);
  };
  const inRange = x.db.syllabusAlerts.filter((a) => a.schoolId === x.school.id && a.date >= from && a.date <= to && own(a) && (!q.classId || (a.divisionId !== null && x.db.divisions.find((d) => d.id === a.divisionId)?.classId === q.classId) || (!!a.classKeys && a.classKeys.includes(x.db.classes.find((c) => c.id === q.classId)?.key ?? ''))));
  const counts: SyllabusAlertListDto['counts'] = {};
  for (const a of inRange) counts[a.kind] = (counts[a.kind] ?? 0) + 1;
  const shown = inRange.filter((a) => !q.kind || a.kind === q.kind).sort((a, b) => b.queuedAt - a.queuedAt || (a.id < b.id ? 1 : -1));
  const items = shown.map((a): SyllabusAlertDto => {
    const division = a.divisionId ? x.db.divisions.find((d) => d.id === a.divisionId) : undefined;
    const cls = division ? x.db.classes.find((c) => c.id === division.classId) : undefined;
    return {
      id: a.id,
      kind: a.kind,
      divisionId: a.divisionId,
      divisionLabel: division ? divisionLabelOfRec(x.db, division) : null,
      classLabel: cls ? classLabelOf(cls) : null,
      subjectId: a.subjectId,
      subjectName: a.subjectId ? subjectNameOf(x.db, a.subjectId) : null,
      personId: a.personId,
      personName: x.db.people.find((p) => p.id === a.personId)?.name ?? '',
      personRole: roleLabelOf(x.db, x.school.id, a.personId, a.kind, x.today, a.lag !== null),
      lag: a.kind === 'plan_reminder_1' || a.kind === 'plan_reminder_2' || a.kind === 'plan_not_submitted' ? null : a.lag,
      message: a.message,
      queuedAt: a.queuedAt,
      sentAt: a.sentAt,
      week: a.week ?? null,
    };
  });
  return { items, total: items.length, counts, from, to, readOnlyReason: null };
}

/* ---------- c15: Home and Trust ---------- */

export function homeView(x: SylX): SyllabusHomeDto {
  releaseDueCheck(x);
  releasePlanAlerts(x);
  if (isTrustee(x.acc)) return { kind: 'none', now: [], leader: null, lessonPlans: null };
  const year = workYear(x.db, x.school.id);
  if (!year) return { kind: 'none', now: [], leader: null, lessonPlans: null };
  const lessonPlans = homePlans(x);
  if (isBuilderRole(x.acc)) {
    const s = scoped(x, {});
    const t = tilesOf(s.filtered.map((r) => r.figures.figures));
    let unpublished: number | null = null;
    if (isPrincipal(x.acc)) {
      unpublished = 0;
      for (const cls of x.db.classes.filter((c) => c.schoolId === x.school.id && c.yearId === year.id)) {
        for (const slot of classSlots(x.db, cls)) if (syllabusOfSlot(x.db, year.id, cls.id, slot.stream, slot.subjectId)?.status !== 'published') unpublished += 1;
      }
    }
    return { kind: 'leader', now: [], leader: { coveredPercent: t.covered.percent, plannedPercent: t.planned.percent, behind: t.behind, plansMissing: t.plansMissing, unpublished }, lessonPlans };
  }
  const mine = x.acc.staffId ? collect(x.db, x.school, year, x.today, x.today).rows.filter((r) => r.teacher.id === x.acc.staffId) : [];
  if (mine.length === 0 && x.acc.role !== 'teacher') return { kind: 'none', now: [], leader: null, lessonPlans };
  const now: HomeNowDto[] = mine
    .sort((a, b) => byOrder(a, b, x.db))
    .map((r) => ({
      divisionId: r.ds.division.id,
      divisionLabel: divisionLabelOfRec(x.db, r.ds.division),
      subjectId: r.ds.subjectId,
      subjectName: subjectNameOf(x.db, r.ds.subjectId),
      chapterId: r.figures.now?.chapter.id ?? null,
      chapterName: r.figures.now?.chapter.name ?? null,
      stage: r.figures.figures.stage,
      status: r.figures.figures.status,
      statusLabel: r.figures.figures.statusLabel,
    }));
  return { kind: 'teacher', now, leader: null, lessonPlans };
}

/** Totals of one school for the Trust cards: rows with a plan only (R22). */
export function schoolTotals(db: MockDb, school: SchoolRecord, today: string): { covered: number; planned: number; behind: number; plansMissing: number; noTeacher: number; year: AcademicYearRecord | undefined; published: number; boards: string[] } {
  const year = workYear(db, school.id);
  if (!year) return { covered: 0, planned: 0, behind: 0, plansMissing: 0, noTeacher: 0, year, published: 0, boards: [] };
  const c = collect(db, school, year, today, today);
  const t = tilesOf(c.rows.map((r) => r.figures.figures));
  const boards = [...new Set(db.classes.filter((k) => k.schoolId === school.id && k.yearId === year.id && k.board !== 'NONE').map((k) => String(k.board)))];
  return { covered: t.covered.percent, planned: t.planned.percent, behind: t.behind, plansMissing: t.plansMissing, noTeacher: c.noTeacher.length, year, published: c.rows.length + c.noTeacher.length, boards };
}

export function trustView(db: MockDb, schools: readonly SchoolRecord[], today: string, now: number): TrustSyllabusDto {
  const out: TrustSyllabusSchoolDto[] = [];
  for (const s of schools) {
    if (s.status === 'archived') continue;
    const t = schoolTotals(db, s, today);
    if (!t.year || t.published === 0) continue;
    out.push({ schoolId: s.id, schoolName: s.name, board: t.boards.join(' / '), yearLabel: t.year.name, coveredPercent: t.covered, plannedPercent: t.planned, behind: t.behind, plansMissing: t.plansMissing, noTeacher: t.noTeacher, lessonPlans: countOfSchool({ db, school: s, today, now }) });
  }
  return { schools: out.sort((a, b) => a.schoolName.localeCompare(b.schoolName)), reason: out.length === 0 ? 'No school of the Trust has a published syllabus yet.' : null };
}
