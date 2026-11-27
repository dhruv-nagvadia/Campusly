import type {
  MarkFooterDto,
  MarkHistoryDto,
  MarkSheetCanDto,
  MarkSheetDto,
  MarkStudentRowDto,
  MarksClassButtonDto,
  MarksClassViewCellDto,
  MarksClassViewDto,
  MarksClassViewSheetDto,
  MarksClassViewStudentDto,
  MarksCountsDto,
  MarksExamChoiceDto,
  MarksHomeDto,
  MarksNoTeacherDto,
  MarksOpenClassDto,
  MarksOpenPreviewDto,
  MarksProgressCanDto,
  MarksProgressDto,
  MarksSheetRowDto,
  MyMarkSheetDto,
  MyMarksDto,
  MyMarksExamDto,
} from '@/api/dto/marks';
import { isoDayText } from '@/domain/examGrading';
import { EXAM_TEXTS } from '@/domain/exams';
import {
  MARKS_PROGRESS_PAGE,
  MARKS_TEXTS,
  MARK_HISTORY_ACTION_LABELS,
  MARK_HISTORY_PAGE,
  MARK_SHEET_PART_LABELS,
  MARK_SHEET_STATUS_LABELS,
  passMarkInMarks,
  computePaperTotal,
  type MarkPaperTotal,
  type MarkValue,
  type MarkCode,
  type MarkSheetStatus,
  type MarksClassState,
  shortDayText,
  sheetStats,
} from '@/domain/marks';
import { classIndex } from '@/domain/school';
import { defaultYear } from './calendarCore';
import type { AcademicYearRecord, ExamRecord, MarkSheetRecord } from './db';
import { examSetupReady } from './examCore';
import { notFound } from './http';
import { awayOn } from './leaveService';
import { cellCovers, hasStaffRecord, readsProgress } from './marksAccess';
import {
  classIsLocked,
  classLabelById,
  classOf,
  classOpenBlock,
  dayOf,
  denied,
  divisionLabel,
  entryStateOf,
  flagOf,
  isInternal,
  lastPaperDate,
  lastPaperDateOf,
  marksClassIds,
  marksSettingsOf,
  nameOfPerson,
  openOf,
  opensOf,
  ownerOf,
  papersToCome,
  paperOfSheet,
  planSheets,
  rosterIndex,
  roleOnSheet,
  sheetOfSpec,
  sheetState,
  sheetsOfExam,
  staffById,
  subjectNameOf,
  studentName,
  timeOf,
  writeBlockReason,
  partOrder,
  type MarksX,
  type OwnerInfo,
  type RosterIndex,
  type SheetState,
} from './marksCore';
import { staffName } from './leaveService';
import { changesOfSheet, pendingChangesOfSchool, payloadOf } from './marksChange';
import { activeGraceOf } from './marksGrace';
import { lockCan } from './marksLocks';
import { mayGiveGrace, moderationExams, moderationWaitingOf, seesModeration } from './marksModeration';

/**
 * The answers of marks entry (Flow 15b-1): the progress board (b1), the open preview (b2), my marks entry (b3), the grid (b4), the history (b15), the
 * class view (b7) and the Home figures (b14). Nothing is stored that can be worked out: entered counts, status, averages and flags are computed here.
 */

/* ---------- years and exams ---------- */

export function workYearOf(x: MarksX): AcademicYearRecord {
  const y = defaultYear(x.db, x.school.id);
  if (!y) throw notFound('This academic year was not found.');
  return y;
}

export const yearEditableFor = (y: AcademicYearRecord): boolean => y.status !== 'closed' || !!y.reopen;

const termName = (x: MarksX, e: ExamRecord): string => x.db.academicYears.find((y) => y.id === e.yearId)?.terms.find((t) => t.id === e.termId)?.name ?? '';

/** Exams the caller may see on the board: the Principal, the Vice Principal, the office and a Trustee every one; the exam cell the groups in its scope. */
export const canSeeExam = (x: MarksX, e: ExamRecord): boolean => x.acc.all || x.acc.kind === 'office' || x.acc.kind === 'trustee' || cellCovers(x.acc, e.groupId);

/** Why marks entry cannot open for any class of the exam yet (the setup first), null when it can open for at least one class or is open already. */
export function examOpenBlock(x: MarksX, e: ExamRecord): string | null {
  const setup = examSetupReady(x.db, e);
  if (!setup.ok) return setup.reasons[0] ?? MARKS_TEXTS.notReadyExam;
  const classes = marksClassIds(x.db, e);
  if (classes.length === 0) return 'This exam has no papers to enter marks for.';
  if (classes.every((c) => !!openOf(x.db, e.id, c))) return null;
  const free = classes.filter((c) => !openOf(x.db, e.id, c));
  const blocks = free.map((c) => classOpenBlock(x.db, e, c));
  return blocks.every((b) => b !== null) ? (blocks[0] ?? null) : null;
}

export function examChoice(x: MarksX, e: ExamRecord): MarksExamChoiceDto {
  const opens = opensOf(x.db, e.id).map((o) => o.deadline).sort();
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    termName: termName(x, e),
    classLabels: [...e.classIds].sort((a, b) => classIndex(classOf(x.db, a)?.key ?? '1') - classIndex(classOf(x.db, b)?.key ?? '1')).map((c) => classLabelById(x.db, c)),
    lastPaperDate: isInternal(e) ? null : lastPaperDateOf(e),
    entryState: entryStateOf(x.db, e),
    reopened: !!e.reopen,
    openBlockedReason: examOpenBlock(x, e),
    deadline: opens[0] ?? null,
  };
}

const termIndex = (x: MarksX, e: ExamRecord): number => x.db.academicYears.find((y) => y.id === e.yearId)?.terms.findIndex((t) => t.id === e.termId) ?? 0;

/** The exams of the year, those in marks entry first, then the ones that can open, then the rest. */
export function examChoices(x: MarksX, y: AcademicYearRecord, only?: (e: ExamRecord) => boolean): { exams: ExamRecord[]; choices: MarksExamChoiceDto[] } {
  const all = x.db.exams.filter((e) => e.schoolId === x.school.id && e.yearId === y.id && canSeeExam(x, e) && (!only || only(e)));
  const rows = all.map((e) => ({ e, c: examChoice(x, e) }));
  const rank = (c: MarksExamChoiceDto): number => (c.entryState !== 'not_open' ? 0 : c.openBlockedReason === null ? 1 : 2);
  rows.sort(
    (a, b) =>
      rank(a.c) - rank(b.c) ||
      (rank(a.c) === 0 ? (a.c.deadline ?? '9999').localeCompare(b.c.deadline ?? '9999') : 0) ||
      termIndex(x, a.e) - termIndex(x, b.e) ||
      (a.e.from ?? '9999').localeCompare(b.e.from ?? '9999') ||
      a.e.name.localeCompare(b.e.name),
  );
  return { exams: rows.map((r) => r.e), choices: rows.map((r) => r.c) };
}

/* ---------- b2: open preview ---------- */

export function openPreviewClasses(x: MarksX, e: ExamRecord): MarksOpenClassDto[] {
  const { db } = x;
  const y = db.academicYears.find((v) => v.id === e.yearId) as AcademicYearRecord;
  const setup = examSetupReady(db, e);
  return marksClassIds(db, e).map((classId) => {
    const open = openOf(db, e.id, classId);
    const resume = !!open && !!e.reopen;
    const specs = planSheets(db, e, classId);
    const missing = specs.filter((s) => !sheetOfSpec(db, e, s));
    const noTeacher: MarksNoTeacherDto[] = specs
      .filter((s) => !ownerOf(db, { divisionId: s.divisionId, subjectId: s.paper.subjectId, part: s.part }, x.today).staffId)
      .map((s) => ({ classId, divisionId: s.divisionId, divisionLabel: divisionLabel(db, s.divisionId), subjectId: s.paper.subjectId, subjectName: subjectNameOf(db, s.paper.subjectId), part: s.part, partLabel: MARK_SHEET_PART_LABELS[s.part] }));
    let blocked: string | null = null;
    if (!x.acc.cell) blocked = x.acc.kind === 'trustee' ? MARKS_TEXTS.trusteeRead : x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : MARKS_TEXTS.roleCannotOpen;
    else if (!cellCovers(x.acc, e.groupId)) blocked = EXAM_TEXTS.outOfScope;
    else if (!yearEditableFor(y)) blocked = MARKS_TEXTS.closedYear;
    else if (x.lock) blocked = x.lock.message;
    else if (e.stage === 'locked' || e.stage === 'published') blocked = MARKS_TEXTS.lockedSheet;
    else if (!setup.ok) blocked = setup.reasons[0] ?? MARKS_TEXTS.notReadyExam;
    else if (open && !resume) blocked = 'Marks entry is already open for this class.';
    else blocked = classOpenBlock(db, e, classId);
    const state: MarksClassState = open ? (classIsLocked(db, e, classId) ? 'locked' : 'open') : 'not_open';
    return {
      classId,
      label: classLabelById(db, classId),
      state,
      canOpen: blocked === null,
      resume,
      blockedReason: blocked,
      lastPaperDate: isInternal(e) ? null : lastPaperDate(e, classId),
      papersToCome: papersToCome(e, classId, x.today),
      sheetsToCreate: open && !resume ? 0 : missing.length,
      noTeacher: open && !resume ? [] : noTeacher,
      deadline: open?.deadline ?? null,
    };
  });
}

/** A deadline the form offers: 7 calendar days from today, moved to the next school day (the next Monday to Friday that is not a holiday). */
export function suggestedDeadline(x: MarksX, y: AcademicYearRecord): string {
  const holidays = new Set(x.db.holidays.filter((h) => h.yearId === y.id).map((h) => h.date));
  let d = new Date(`${x.today}T00:00:00Z`);
  d = new Date(d.getTime() + 7 * 86_400_000);
  for (let i = 0; i < 14; i += 1) {
    const iso = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidays.has(iso)) return iso;
    d = new Date(d.getTime() + 86_400_000);
  }
  return d.toISOString().slice(0, 10);
}

export function openPreviewDto(x: MarksX, e: ExamRecord): MarksOpenPreviewDto {
  const y = x.db.academicYears.find((v) => v.id === e.yearId) as AcademicYearRecord;
  const classes = openPreviewClasses(x, e);
  const firstReason = classes.find((c) => !c.canOpen && c.state === 'not_open')?.blockedReason ?? classes.find((c) => !c.canOpen)?.blockedReason ?? null;
  const any = classes.some((c) => c.canOpen);
  return {
    exam: examChoice(x, e),
    today: x.today,
    setup: examSetupReady(x.db, e),
    internal: isInternal(e),
    classes,
    suggestedDeadline: suggestedDeadline(x, y),
    can: { open: any, reason: any ? null : firstReason },
  };
}

/* ---------- b1: the progress board ---------- */

const STATUS_RANK: Record<MarkSheetStatus, number> = { not_started: 0, draft: 1, submitted: 2, locked: 3 };

interface Built {
  s: MarkSheetRecord;
  st: SheetState;
  owner: OwnerInfo;
  deadline: string | null;
  overdue: boolean;
  classKey: number;
}

function buildSheets(x: MarksX, e: ExamRecord, idx: RosterIndex): Built[] {
  const opens = opensOf(x.db, e.id);
  return sheetsOfExam(x.db, e.id)
    .filter((s) => opens.some((o) => o.classId === s.classId))
    .map((s) => {
      const st = sheetState(x.db, e, s, idx, x.today);
      const deadline = opens.find((o) => o.classId === s.classId)?.deadline ?? null;
      return {
        s,
        st,
        owner: ownerOf(x.db, s, x.today),
        deadline,
        overdue: !st.done && deadline !== null && x.today > deadline,
        classKey: classIndex(classOf(x.db, s.classId)?.key ?? '1'),
      };
    });
}

const byOrder = (x: MarksX) => (a: Built, b: Built): number =>
  a.classKey - b.classKey || divisionLabel(x.db, a.s.divisionId).localeCompare(divisionLabel(x.db, b.s.divisionId)) || subjectNameOf(x.db, a.s.subjectId).localeCompare(subjectNameOf(x.db, b.s.subjectId)) || partOrder(a.s.part) - partOrder(b.s.part);

const pendingFirst = (x: MarksX) => (a: Built, b: Built): number =>
  Number(a.st.done) - Number(b.st.done) || Number(b.overdue) - Number(a.overdue) || STATUS_RANK[a.st.status] - STATUS_RANK[b.st.status] || byOrder(x)(a, b);

/** "Theory submitted, Practical pending" for a paper whose parts differ (MC20). */
function partNotes(all: readonly Built[]): Map<string, string> {
  const groups = new Map<string, Built[]>();
  for (const b of all) {
    const key = `${b.s.divisionId}|${b.s.paperId}`;
    const g = groups.get(key);
    if (g) g.push(b);
    else groups.set(key, [b]);
  }
  const out = new Map<string, string>();
  for (const [key, g] of groups) {
    if (g.length < 2 || g.every((b) => b.st.done === g[0]?.st.done)) continue;
    const sorted = [...g].sort((a, b) => partOrder(a.s.part) - partOrder(b.s.part));
    const done = sorted.filter((b) => b.st.done).map((b) => MARK_SHEET_PART_LABELS[b.s.part]);
    const wait = sorted.filter((b) => !b.st.done).map((b) => MARK_SHEET_PART_LABELS[b.s.part]);
    out.set(key, MARKS_TEXTS.partPending(done.join(' and '), wait.join(' and ')));
  }
  return out;
}

function rowOf(x: MarksX, e: ExamRecord, b: Built, notes: Map<string, string>, away: Map<string, string>, settings: ReturnType<typeof marksSettingsOf>): MarksSheetRowDto {
  const { s, st } = b;
  const stats = sheetStats(st.counted.map((r) => st.totals.get(r.student.id) as MarkPaperTotal));
  const show = x.acc.seeAverages;
  const cls = classOf(x.db, s.classId);
  return {
    sheetId: s.id,
    classId: s.classId,
    classLabel: classLabelById(x.db, s.classId),
    divisionId: s.divisionId,
    divisionLabel: divisionLabel(x.db, s.divisionId),
    subjectId: s.subjectId,
    subjectName: subjectNameOf(x.db, s.subjectId),
    part: s.part,
    partLabel: MARK_SHEET_PART_LABELS[s.part],
    teacher: b.owner.staffId ? { id: b.owner.staffId, name: b.owner.name as string } : null,
    noTeacher: !b.owner.staffId,
    onLeave: !!b.owner.personId && away.has(b.owner.personId),
    students: st.students,
    entered: st.entered,
    enteredText: MARKS_TEXTS.enteredCount(st.entered, st.students),
    averageMarks: show ? stats.average : null,
    averagePercent: show ? stats.averagePercent : null,
    status: st.status,
    statusLabel: MARK_SHEET_STATUS_LABELS[st.status],
    partNote: notes.get(`${s.divisionId}|${s.paperId}`) ?? null,
    flag: show ? flagOf(st, settings) : null,
    mine: !!x.acc.staffId && b.owner.staffId === x.acc.staffId,
    onBehalf: !!s.behalf,
    deadline: b.deadline,
    overdue: b.overdue,
    submittedAt: s.submittedAt,
    lastSavedAt: s.lastSavedAt,
    canOpen: x.acc.cell && !!cls && !!e,
  };
}

function remindersLine(x: MarksX): string | null {
  const today = x.db.markReminders.filter((r) => r.schoolId === x.school.id && r.day === x.today);
  if (today.length === 0) return null;
  const last = Math.max(...today.map((r) => r.at));
  return `Reminders sent today at ${timeOf(last)}: ${today.length}`;
}

/** `status` keeps the sheets of one status (or `pending`: not submitted yet) over the whole exam, `all` returns every row without paging (the pending print). */
export function progressDto(x: MarksX, q: { examId?: string; classId?: string; page?: number; status?: string; all?: boolean }): MarksProgressDto {
  if (!readsProgress(x.acc)) throw denied();
  const { db } = x;
  const y = workYearOf(x);
  const settings = marksSettingsOf(db, x.school.id);
  const { exams, choices } = examChoices(x, y);
  if (q.examId && !exams.some((e) => e.id === q.examId)) throw notFound('We could not find that.');
  const inEntry = choices.findIndex((c) => c.entryState !== 'not_open');
  const canOpenNext = choices.findIndex((c) => c.openBlockedReason === null && c.entryState === 'not_open');
  const pick = q.examId ? exams.findIndex((e) => e.id === q.examId) : inEntry >= 0 ? inEntry : Math.max(canOpenNext, 0);
  const e = exams[pick];
  const choice = choices[pick] ?? null;
  const editable = yearEditableFor(y);
  const readOnly = !editable ? MARKS_TEXTS.closedYear : x.lock ? x.lock.message : x.acc.kind === 'trustee' ? MARKS_TEXTS.trusteeRead : x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : null;
  const base = {
    yearId: y.id,
    yearLabel: y.name,
    yearStatus: y.status,
    yearReopened: !!y.reopen,
    today: x.today,
    exams: choices,
    exam: choice,
    remindersText: remindersLine(x),
    reminderTime: settings.reminderTime,
  };
  const canOf = (built: readonly Built[] | null): MarksProgressCanDto => {
    const cell = x.acc.cell;
    const frozen = !editable ? MARKS_TEXTS.closedYear : x.lock ? x.lock.message : null;
    const roleText = x.acc.kind === 'trustee' ? MARKS_TEXTS.trusteeRead : x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : MARKS_TEXTS.roleCannotOpen;
    const gate = (ok: boolean, reason: string | null): { ok: boolean; reason: string | null } => (!cell ? { ok: false, reason: roleText } : frozen ? { ok: false, reason: frozen } : ok ? { ok: true, reason: null } : { ok: false, reason });
    const preview = e ? openPreviewClasses(x, e) : [];
    const canOpenAny = preview.some((c) => c.canOpen);
    const open = e ? gate(canOpenAny, preview.find((c) => !c.canOpen)?.blockedReason ?? MARKS_TEXTS.notReadyExam) : gate(false, 'There is no exam yet.');
    const anyOpen = !!e && opensOf(db, e.id).length > 0;
    const extend = gate(anyOpen, MARKS_TEXTS.notOpen);
    const anyOpenInSchool = db.markOpens.some((o) => o.schoolId === x.school.id);
    const remind = gate(anyOpenInSchool, MARKS_TEXTS.notOpen);
    const row = gate(anyOpen, MARKS_TEXTS.notOpen);
    const mine = hasStaffRecord(x.acc) && !!built && built.some((b) => b.owner.staffId === x.acc.staffId);
    const lockState = lockCan(x, e);
    return {
      open: open.ok,
      openReason: open.reason,
      extendDeadline: extend.ok,
      extendDeadlineReason: extend.reason,
      runReminders: remind.ok,
      runRemindersReason: remind.reason,
      sendBack: row.ok,
      enterOnBehalf: row.ok,
      export: cell || x.acc.kind === 'trustee',
      seeAverages: x.acc.seeAverages,
      mySheets: mine,
      lock: lockState.lock,
      lockReason: lockState.lockReason,
      unlock: lockState.unlock,
      moderate: seesModeration(x),
      register: cell || x.acc.kind === 'trustee' || x.acc.kind === 'office' || x.acc.ownDivisions.size > 0,
      settings: cell,
    };
  };
  if (!e) {
    return { ...base, counts: { sheets: 0, submitted: 0, draft: 0, notStarted: 0, locked: 0, changesAfterLock: 0 }, classes: [], classId: null, rows: [], total: 0, page: 1, pageSize: MARKS_PROGRESS_PAGE, can: canOf(null), readOnlyReason: readOnly };
  }
  if (q.classId && !marksClassIds(db, e).includes(q.classId)) throw notFound('We could not find that.');
  const idx = rosterIndex(db, e.yearId);
  const built = buildSheets(x, e, idx);
  const counts: MarksCountsDto = { sheets: built.length, submitted: 0, draft: 0, notStarted: 0, locked: 0, changesAfterLock: db.approvalRequests.filter((r) => r.action === 'marks_change' && r.status === 'Approved' && payloadOf(r)?.examId === e.id).length };
  for (const b of built) {
    if (b.st.status === 'submitted' || (b.st.students === 0 && b.st.status !== 'locked')) counts.submitted += 1;
    else if (b.st.status === 'draft') counts.draft += 1;
    else if (b.st.status === 'not_started') counts.notStarted += 1;
    else counts.locked += 1;
  }
  const classes: MarksClassButtonDto[] = marksClassIds(db, e).map((classId) => {
    const mine = built.filter((b) => b.s.classId === classId);
    const open = openOf(db, e.id, classId);
    const pending = mine.filter((b) => !b.st.done).length;
    return {
      classId,
      label: classLabelById(db, classId),
      state: open ? (classIsLocked(db, e, classId) ? 'locked' : 'open') : 'not_open',
      sheets: mine.length,
      submitted: mine.length - pending,
      pending,
      allSubmitted: mine.length > 0 && pending === 0,
      deadline: open?.deadline ?? null,
      papersToCome: papersToCome(e, classId, x.today),
      noTeacher: mine.filter((b) => !b.owner.staffId).length,
    };
  });
  const notes = partNotes(built);
  const away = awayOn(db, x.school.id, x.today);
  const wantStatus = (b: Built): boolean => !q.status || (q.status === 'pending' ? !b.st.done : b.st.status === q.status);
  const chosen = built.filter((b) => (!q.classId || b.s.classId === q.classId) && wantStatus(b)).sort(q.classId ? byOrder(x) : pendingFirst(x));
  const all = chosen.map((b) => rowOf(x, e, b, notes, away, settings));
  const whole = !!q.classId || !!q.all;
  const page = whole ? 1 : Math.max(1, Math.floor(q.page ?? 1));
  const pageSize = whole ? Math.max(all.length, MARKS_PROGRESS_PAGE) : MARKS_PROGRESS_PAGE;
  return {
    ...base,
    counts,
    classes,
    classId: q.classId ?? null,
    rows: whole ? all : all.slice((page - 1) * pageSize, page * pageSize),
    total: all.length,
    page,
    pageSize,
    can: canOf(built),
    readOnlyReason: readOnly,
  };
}

/** Every row of the exam the caller sees, in the order of the board (for the CSV and the pending list). */
export function progressRows(x: MarksX, e: ExamRecord, classId?: string): MarksSheetRowDto[] {
  const idx = rosterIndex(x.db, e.yearId);
  const settings = marksSettingsOf(x.db, x.school.id);
  const built = buildSheets(x, e, idx);
  const notes = partNotes(built);
  const away = awayOn(x.db, x.school.id, x.today);
  return built
    .filter((b) => !classId || b.s.classId === classId)
    .sort(pendingFirst(x))
    .map((b) => rowOf(x, e, b, notes, away, settings));
}

/* ---------- b3: my marks entry ---------- */

function mySheetOf(x: MarksX, e: ExamRecord, b: Built, y: AcademicYearRecord): MyMarkSheetDto {
  const { s, st } = b;
  const settings = marksSettingsOf(x.db, x.school.id);
  const behalf = s.behalf && s.behalf.byPersonId !== x.person.id ? `${nameOfPerson(x.db, s.behalf.byPersonId)} entered these marks for you.` : null;
  const block = writeBlockReason(x, e, s.classId);
  return {
    sheetId: s.id,
    classLabel: classLabelById(x.db, s.classId),
    divisionId: s.divisionId,
    divisionLabel: divisionLabel(x.db, s.divisionId),
    subjectName: subjectNameOf(x.db, s.subjectId),
    part: s.part,
    partLabel: MARK_SHEET_PART_LABELS[s.part],
    students: st.students,
    entered: st.entered,
    enteredText: MARKS_TEXTS.enteredCount(st.entered, st.students),
    status: st.status,
    statusLabel: MARK_SHEET_STATUS_LABELS[st.status],
    deadline: b.deadline,
    overdue: b.overdue,
    flag: flagOf(st, settings),
    onBehalfLine: behalf,
    readOnlyReason: !yearEditableFor(y) ? MARKS_TEXTS.closedYear : block ? block.message : null,
  };
}

export function myMarksDto(x: MarksX, q: { examId?: string }): MyMarksDto {
  if (x.acc.kind === 'trustee') throw denied();
  const { db } = x;
  const y = workYearOf(x);
  const settings = marksSettingsOf(db, x.school.id);
  const examsOfYear = db.exams.filter((e) => e.schoolId === x.school.id && e.yearId === y.id);
  if (q.examId && !examsOfYear.some((e) => e.id === q.examId)) throw notFound('We could not find that.');
  const mine = x.acc.staffId;
  const out: MyMarksExamDto[] = [];
  const idx = rosterIndex(db, y.id);
  const examIds = new Map<string, string | null>();
  for (const e of examsOfYear) {
    if (q.examId && e.id !== q.examId) continue;
    const opens = opensOf(db, e.id);
    if (opens.length === 0) continue;
    const built = buildSheets(x, e, idx);
    const own = mine ? built.filter((b) => b.owner.staffId === mine).sort(pendingFirst(x)) : [];
    for (const b of built) if (x.acc.ownDivisions.has(b.s.divisionId) && !examIds.has(b.s.divisionId)) examIds.set(b.s.divisionId, e.id);
    if (own.length === 0) continue;
    const counts = { sheets: own.length, submitted: 0, draft: 0, notStarted: 0, locked: 0 };
    for (const b of own) {
      if (b.st.status === 'locked') counts.locked += 1;
      else if (b.st.status === 'submitted' || b.st.students === 0) counts.submitted += 1;
      else if (b.st.status === 'draft') counts.draft += 1;
      else counts.notStarted += 1;
    }
    const deadlines = own.map((b) => b.deadline).filter((d): d is string => !!d).sort();
    out.push({
      examId: e.id,
      examName: e.name,
      termName: termName(x, e),
      entryState: entryStateOf(db, e),
      deadline: deadlines[0] ?? null,
      overdue: own.some((b) => b.overdue),
      summary: `${counts.submitted} of ${counts.sheets} submitted`,
      counts,
      sheets: own.map((b) => mySheetOf(x, e, b, y)),
    });
  }
  out.sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.examName.localeCompare(b.examName));
  const divisions = [...x.acc.ownDivisions.entries()]
    .map(([divisionId, role]) => ({ divisionId, role }))
    .filter((d) => db.divisions.some((v) => v.id === d.divisionId && v.yearId === y.id))
    .map((d) => {
      let pending = 0;
      for (const e of examsOfYear) {
        if (opensOf(db, e.id).length === 0) continue;
        pending += buildSheets(x, e, idx).filter((b) => b.s.divisionId === d.divisionId && !b.st.done).length;
      }
      return { divisionId: d.divisionId, label: divisionLabel(db, d.divisionId), role: d.role, pending, examId: examIds.get(d.divisionId) ?? null };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  const allocated = !!mine && db.subjectAllocations.some((r) => r.staffId === mine && r.yearId === y.id && r.from <= x.today && (!r.to || r.to >= x.today));
  void settings;
  return {
    yearId: y.id,
    yearLabel: y.name,
    yearStatus: y.status,
    yearReopened: !!y.reopen,
    today: x.today,
    exams: out,
    divisions,
    noAllocation: !allocated,
    readOnlyReason: !yearEditableFor(y) ? MARKS_TEXTS.closedYear : x.lock ? x.lock.message : null,
  };
}

/* ---------- b4: the grid ---------- */

/** Grid, footer and totals of one sheet for the caller (MC25 values hidden, MD11). */
export function sheetDto(x: MarksX, e: ExamRecord, s: MarkSheetRecord, idx?: RosterIndex): MarkSheetDto {
  const { db } = x;
  const index = idx ?? rosterIndex(db, e.yearId);
  const settings = marksSettingsOf(db, x.school.id);
  const st = sheetState(db, e, s, index, x.today);
  const role = roleOnSheet(x, e, s);
  const open = openOf(db, e.id, s.classId);
  const paper = paperOfSheet(e, s);
  const hidden = !role.isOwner && !role.cell && role.classTeacher && !s.submitted;
  const away = awayOn(db, x.school.id, x.today);
  const block = writeBlockReason(x, e, s.classId);
  let editReason: string | null = null;
  if (!role.writes) editReason = role.classTeacher ? MARKS_TEXTS.classTeacherReadOnly : MARKS_TEXTS.examCellReadOnly;
  else if (block) editReason = block.message;
  const edit = role.writes && !block;
  const exam = x.acc.cell;
  const sheetLocked = classIsLocked(db, e, s.classId);
  const requestReason = !sheetLocked ? MARKS_TEXTS.notLockedYet : !role.isOwner && !role.cell ? 'Only the teacher of this sheet or the exam cell asks for a change.' : x.lock ? x.lock.message : !yearEditableFor(db.academicYears.find((v) => v.id === e.yearId) as AcademicYearRecord) ? MARKS_TEXTS.closedYear : null;
  const requestOk = requestReason === null;
  const can: MarkSheetCanDto = {
    edit,
    editReason,
    submit: edit && st.students > 0,
    import: edit,
    importReason: edit ? null : editReason,
    sendBack: exam && !block && s.submitted && role.cell,
    sendBackReason: !role.cell ? 'Only the exam cell sends a sheet back.' : block ? block.message : !s.submitted ? 'This sheet is not submitted, so there is nothing to send back.' : null,
    enterOnBehalf: edit && !role.isOwner && role.cell,
    history: role.isOwner || role.cell,
    print: role.isOwner || role.cell,
    requestChange: requestOk,
    requestChangeReason: requestOk ? null : requestReason,
  };
  const students: MarkStudentRowDto[] = st.rows.map((r) => {
    const cells = st.comps.map((c) => {
      const fix = s.corrections?.[r.student.id]?.[c.id];
      return { componentId: c.id, value: hidden ? null : (s.values[r.student.id]?.[c.id]?.[0] ?? null), corrected: !hidden && !!fix, ...(!hidden && fix ? { originalValue: fix.original } : {}) };
    });
    // grace belongs to the paper total; a whole-paper sheet shows it, a theory or practical part does not (moderation and the register show the paper)
    const grace = s.part === 'whole' && !hidden ? (activeGraceOf(db, e.id, r.student.id, s.paperId)?.grace ?? 0) : 0;
    const t = computePaperTotal(cells.map((c, i) => ({ value: c.value, max: st.comps[i]?.max ?? 0 })), grace);
    return {
      studentId: r.student.id,
      roll: r.roll,
      name: studentName(r.student),
      admissionNo: r.student.admissionNo,
      left: r.kind === 'leaver' && r.leftOn ? { on: r.leftOn, text: MARKS_TEXTS.leftOn(shortDayText(r.leftOn)) } : null,
      joinedOn: r.kind === 'joiner' ? r.joinedOn : null,
      movedNote: r.movedNote,
      cells,
      total: { marks: t.marks, max: t.max, percent: t.percent, leftOut: t.leftOut, hasAbsent: t.hasAbsent, grace, graceText: grace > 0 ? MARKS_TEXTS.graceMarks(grace) : null },
    };
  });
  const countedIds = new Set(st.counted.map((r) => r.student.id));
  const counted = students.filter((r) => countedIds.has(r.studentId));
  const stats = sheetStats(counted.map((r) => ({ marks: r.total.marks, percent: r.total.percent })));
  const footer: MarkFooterDto = {
    students: st.students,
    entered: stats.entered,
    average: stats.average,
    highest: stats.highest,
    columns: st.comps.map((c, i) => {
      const vals = counted.map((r) => r.cells[i]?.value ?? null);
      const numeric = vals.filter((v): v is number | 'AB' => v !== null && v !== 'ML' && v !== 'EX').map((v) => (v === 'AB' ? 0 : v));
      return {
        componentId: c.id,
        entered: vals.filter((v) => v !== null).length,
        average: numeric.length > 0 ? Math.round((numeric.reduce((a, b) => a + b, 0) / numeric.length) * 100) / 100 : null,
        highest: numeric.length > 0 ? Math.max(...numeric) : null,
      };
    }),
  };
  const submittedName = nameOfPerson(db, s.submittedBy);
  const behalf = s.behalf
    ? (() => {
        const forName = s.behalf.forStaffId ? (staffById(db, s.behalf.forStaffId) ? staffName(db, staffById(db, s.behalf.forStaffId) as never) : null) : null;
        const byName = nameOfPerson(db, s.behalf.byPersonId);
        return { reason: s.behalf.reason, byName, forName, at: s.behalf.at, line: forName ? MARKS_TEXTS.onBehalfLine(byName, forName) : MARKS_TEXTS.onBehalfLineNoOwner(byName) };
      })()
    : null;
  const deadline = open?.deadline ?? null;
  const passMark = st.passPercent === null ? null : passMarkInMarks(st.passPercent, st.sheetMax);
  return {
    id: s.id,
    examId: e.id,
    examName: e.name,
    examType: e.type,
    termName: termName(x, e),
    classId: s.classId,
    classLabel: classLabelById(db, s.classId),
    divisionId: s.divisionId,
    divisionLabel: divisionLabel(db, s.divisionId),
    subjectId: s.subjectId,
    subjectName: subjectNameOf(db, s.subjectId),
    part: s.part,
    partLabel: MARK_SHEET_PART_LABELS[s.part],
    status: st.status,
    statusLabel: MARK_SHEET_STATUS_LABELS[st.status],
    version: s.version,
    revision: s.revision,
    deadline,
    overdue: !st.done && deadline !== null && x.today > deadline,
    open: !!open,
    components: st.comps,
    sheetMax: st.sheetMax,
    paperMax: paper?.max ?? st.sheetMax,
    passPercent: st.passPercent,
    passMark,
    halfMarks: settings.halfMarks,
    owner: role.owner.staffId ? { id: role.owner.staffId, name: role.owner.name as string } : null,
    noTeacher: !role.owner.staffId,
    onLeave: !!role.owner.personId && away.has(role.owner.personId),
    students,
    footer: hidden ? { students: st.students, entered: 0, average: null, highest: null, columns: st.comps.map((c) => ({ componentId: c.id, entered: 0, average: null, highest: null })) } : footer,
    submittedBy: s.submittedBy ? submittedName : null,
    submittedAt: s.submittedAt,
    submittedLine: s.submitted && s.submittedAt ? MARKS_TEXTS.sheetSubmittedBy(submittedName, isoDayText(dayOf(s.submittedAt))) : null,
    behalf,
    firstSavedAt: s.firstSavedAt,
    lastSavedAt: s.lastSavedAt,
    lastSavedBy: s.lastSavedBy ? nameOfPerson(db, s.lastSavedBy) : null,
    corrected: !!s.corrections && Object.keys(s.corrections).length > 0,
    changes: hidden ? [] : changesOfSheet(db, s.id),
    flag: hidden ? null : flagOf(st, settings),
    historyCount: db.markHistory.filter((h) => h.sheetId === s.id).length,
    can,
    readOnlyReason: edit ? null : hidden ? MARKS_TEXTS.classTeacherDraftHidden : editReason,
    valuesHidden: hidden,
  };
}

/* ---------- b15: history ---------- */

export function historyDto(x: MarksX, e: ExamRecord, s: MarkSheetRecord, page: number): MarkHistoryDto {
  const { db } = x;
  const idx = rosterIndex(db, e.yearId);
  const st = sheetState(db, e, s, idx, x.today);
  const names = new Map(st.rows.map((r) => [r.student.id, studentName(r.student)]));
  const compName = new Map(st.comps.map((c) => [c.id, c.name]));
  const all = db.markHistory
    .map((h, i) => ({ h, i }))
    .filter((v) => v.h.sheetId === s.id)
    .sort((a, b) => b.h.at - a.h.at || b.i - a.i)
    .map((v) => v.h);
  const p = Math.max(1, Math.floor(page || 1));
  const items = all.slice((p - 1) * MARK_HISTORY_PAGE, p * MARK_HISTORY_PAGE).map((h) => ({
    id: h.id,
    at: h.at,
    byName: h.byName,
    onBehalfOf: h.onBehalfOf,
    action: h.action,
    actionLabel: MARK_HISTORY_ACTION_LABELS[h.action],
    summary: h.summary,
    cells: h.cells.map((c) => ({
      studentId: c.studentId,
      studentName: names.get(c.studentId) ?? db.students.find((v) => v.id === c.studentId)?.firstName ?? '',
      componentName: compName.get(c.componentId) ?? '',
      oldValue: c.oldValue,
      newValue: c.newValue,
    })),
    moreCells: Math.max(0, h.changed - h.cells.length),
    note: h.note,
    version: h.version,
  }));
  return { sheetId: s.id, items, total: all.length, page: p, pageSize: MARK_HISTORY_PAGE };
}

/* ---------- b7: class view ---------- */

export function classViewDto(x: MarksX, divisionId: string, examId: string | undefined): MarksClassViewDto {
  const { db } = x;
  const division = db.divisions.find((d) => d.id === divisionId && d.schoolId === x.school.id);
  if (!division) throw notFound('We could not find that.');
  const cls = classOf(db, division.classId);
  const own = x.acc.ownDivisions.has(division.id);
  const groupExams = db.exams.filter((e) => e.schoolId === x.school.id && e.yearId === division.yearId && e.classIds.includes(division.classId));
  const cellSees = (e: ExamRecord): boolean => cellCovers(x.acc, e.groupId);
  if (x.acc.kind === 'trustee' || x.acc.kind === 'office') throw denied();
  const visible = groupExams.filter((e) => own || cellSees(e));
  if (!cls || visible.length === 0 && !own) throw notFound('We could not find that.');
  const openExams = visible.filter((e) => !!openOf(db, e.id, division.classId)).sort((a, b) => (openOf(db, b.id, division.classId)?.openedAt ?? 0) - (openOf(db, a.id, division.classId)?.openedAt ?? 0));
  if (examId && !visible.some((e) => e.id === examId)) throw notFound('We could not find that.');
  const e = examId ? visible.find((v) => v.id === examId) : openExams[0];
  const choices = openExams.map((v) => examChoice(x, v));
  const teacher = x.db.classTeachers.find((r) => r.divisionId === division.id && r.role === 'class' && r.from <= x.today && (!r.to || r.to > x.today));
  const teacherStaff = staffById(db, teacher?.staffId);
  const base = {
    today: x.today,
    exams: choices,
    divisionId: division.id,
    divisionLabel: divisionLabel(db, division.id),
    classId: division.classId,
    classLabel: classLabelById(db, division.classId),
    classTeacher: teacherStaff ? { id: teacherStaff.id, name: staffName(db, teacherStaff) } : null,
  };
  const none = { sheets: [], subjects: [], students: [], counts: { sheets: 0, submitted: 0, draft: 0, notStarted: 0 }, can: { print: false, openSheets: false }, readOnlyReason: null };
  if (!e || !openOf(db, e.id, division.classId)) return { ...base, exam: e ? examChoice(x, e) : null, ...none };
  const idx = rosterIndex(db, e.yearId);
  const built = buildSheets(x, e, idx).filter((b) => b.s.divisionId === division.id);
  const sheets: MarksClassViewSheetDto[] = [...built].sort(pendingFirst(x)).map((b) => ({
    sheetId: b.s.id,
    subjectId: b.s.subjectId,
    subjectName: subjectNameOf(db, b.s.subjectId),
    part: b.s.part,
    partLabel: MARK_SHEET_PART_LABELS[b.s.part],
    teacher: b.owner.staffId ? { id: b.owner.staffId, name: b.owner.name as string } : null,
    noTeacher: !b.owner.staffId,
    onLeave: false,
    entered: b.st.entered,
    students: b.st.students,
    enteredText: MARKS_TEXTS.enteredCount(b.st.entered, b.st.students),
    status: b.st.status,
    statusLabel: MARK_SHEET_STATUS_LABELS[b.st.status],
    flag: flagOf(b.st, marksSettingsOf(db, x.school.id)),
    mine: !!x.acc.staffId && b.owner.staffId === x.acc.staffId,
  }));
  const away = awayOn(db, x.school.id, x.today);
  for (const r of sheets) {
    const b = built.find((v) => v.s.id === r.sheetId);
    r.onLeave = !!b?.owner.personId && away.has(b.owner.personId);
  }
  const papers = new Map<string, Built[]>();
  for (const b of built) {
    const g = papers.get(b.s.paperId);
    if (g) g.push(b);
    else papers.set(b.s.paperId, [b]);
  }
  const paperList = [...papers.entries()]
    .map(([paperId, g]) => ({ paperId, g, paper: e.papers.find((p) => p.id === paperId) }))
    .filter((p) => !!p.paper)
    .sort((a, b) => subjectNameOf(db, a.paper?.subjectId ?? '').localeCompare(subjectNameOf(db, b.paper?.subjectId ?? '')));
  const subjects = paperList.map((p) => ({ subjectId: p.paper?.subjectId ?? '', subjectName: subjectNameOf(db, p.paper?.subjectId ?? ''), paperMax: p.paper?.max ?? 0, allSubmitted: p.g.every((b) => b.s.submitted || b.st.students === 0) }));
  // students: the roll list of the division, whoever takes a subject (an elective shows only for the students who take it)
  const rowsById = new Map<string, { studentId: string; roll: number | null; name: string; left: { on: string; text: string } | null }>();
  for (const b of built) {
    for (const r of b.st.rows) {
      if (rowsById.has(r.student.id)) continue;
      rowsById.set(r.student.id, { studentId: r.student.id, roll: r.roll, name: studentName(r.student), left: r.kind === 'leaver' && r.leftOn ? { on: r.leftOn, text: MARKS_TEXTS.leftOn(shortDayText(r.leftOn)) } : null });
    }
  }
  const students: MarksClassViewStudentDto[] = [...rowsById.values()]
    .sort((a, b) => Number(!!a.left) - Number(!!b.left) || (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.name.localeCompare(b.name))
    .map((r) => {
      let absentPapers = 0;
      const cells: MarksClassViewCellDto[] = paperList.map((p, i) => {
        const subj = subjects[i];
        const sheetsOfPaper = p.g.filter((b) => b.st.rows.some((v) => v.student.id === r.studentId));
        if (sheetsOfPaper.length === 0) return { subjectId: subj?.subjectId ?? '', marks: null, max: 0, percent: null, code: null, hasAbsent: false, leftOut: false };
        const values: { value: MarkValue; max: number }[] = [];
        for (const b of sheetsOfPaper) for (const c of b.st.comps) values.push({ value: b.s.values[r.studentId]?.[c.id]?.[0] ?? null, max: c.max });
        const t = computePaperTotal(values);
        const shown = subj?.allSubmitted ?? false;
        const codes = values.map((v) => v.value);
        const code: MarkCode | null = shown && codes.length > 0 && codes.every((c) => c === codes[0]) && (codes[0] === 'AB' || codes[0] === 'ML' || codes[0] === 'EX') ? (codes[0] as MarkCode) : null;
        if (shown && t.hasAbsent) absentPapers += 1;
        return shown
          ? { subjectId: subj?.subjectId ?? '', marks: t.marks, max: t.max, percent: t.percent, code, hasAbsent: t.hasAbsent, leftOut: t.leftOut }
          : { subjectId: subj?.subjectId ?? '', marks: null, max: t.max, percent: null, code: null, hasAbsent: false, leftOut: false };
      });
      return { studentId: r.studentId, roll: r.roll, name: r.name, left: r.left, cells, absentPapers, absentText: absentPapers > 0 ? MARKS_TEXTS.absentIn(absentPapers) : null };
    });
  const counts = { sheets: built.length, submitted: 0, draft: 0, notStarted: 0 };
  for (const b of built) {
    if (b.st.done) counts.submitted += 1;
    else if (b.st.status === 'draft') counts.draft += 1;
    else counts.notStarted += 1;
  }
  const y = db.academicYears.find((v) => v.id === e.yearId) as AcademicYearRecord;
  return {
    ...base,
    exam: examChoice(x, e),
    sheets,
    subjects,
    students,
    counts,
    can: { print: true, openSheets: true },
    readOnlyReason: !yearEditableFor(y) ? MARKS_TEXTS.closedYear : null,
  };
}

/* ---------- b14: Home figures ---------- */

/** Papers within the grace limit that no grace covers yet, over the locked classes of the year (the Home card of the Principal). */
function moderationWaiting(x: MarksX): number {
  if (!mayGiveGrace(x)) return 0;
  let n = 0;
  for (const e of moderationExams(x)) {
    const settings = marksSettingsOf(x.db, x.school.id);
    if (settings.graceLimit === 0 || !settings.graceExamTypes.includes(e.type)) continue;
    n += moderationWaitingOf(x, e);
  }
  return n;
}

export function homeDto(x: MarksX): MarksHomeDto {
  const { db } = x;
  const none: MarksHomeDto = { today: x.today, teacher: null, cell: null, principal: null };
  if (x.acc.kind === 'trustee' || x.acc.kind === 'office') return none;
  const y = defaultYear(db, x.school.id);
  if (!y) return none;
  const idx = rosterIndex(db, y.id);
  const exams = db.exams.filter((e) => e.schoolId === x.school.id && e.yearId === y.id && opensOf(db, e.id).length > 0 && e.stage !== 'locked' && e.stage !== 'published');
  let teacher: MarksHomeDto['teacher'] = null;
  let cell: MarksHomeDto['cell'] = null;
  const mine = x.acc.staffId;
  for (const e of exams) {
    const built = buildSheets(x, e, idx);
    if (mine) {
      const own = built.filter((b) => b.owner.staffId === mine && !b.st.done);
      const dl = own.map((b) => b.deadline).filter((d): d is string => !!d).sort()[0] ?? null;
      if (own.length > 0 && (!teacher || (dl ?? '9999') < (teacher.deadline ?? '9999'))) {
        teacher = { examId: e.id, examName: e.name, sheetsToEnter: own.length, draft: own.filter((b) => b.st.status === 'draft').length, notStarted: own.filter((b) => b.st.status === 'not_started').length, deadline: dl, overdue: own.some((b) => b.overdue) };
      }
    }
    if (x.acc.cell && canSeeExam(x, e)) {
      const pending = built.filter((b) => !b.st.done);
      const dl = opensOf(db, e.id).map((o) => o.deadline).sort()[0] ?? null;
      if (!cell || (dl ?? '9999') < (cell.deadline ?? '9999')) {
        cell = { examId: e.id, examName: e.name, sheets: built.length, submitted: built.length - pending.length, pending: pending.length, noTeacher: built.filter((b) => !b.owner.staffId).length, overdue: pending.filter((b) => b.overdue).length, deadline: dl };
      }
    }
  }
  return { today: x.today, teacher, cell, principal: x.acc.kind === 'principal' ? { changesWaiting: pendingChangesOfSchool(db, x.school.id), moderationWaiting: moderationWaiting(x) } : null };
}

