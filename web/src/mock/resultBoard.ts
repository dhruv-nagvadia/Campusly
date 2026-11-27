import type { ResultPreviewDto, ResultsBoardDto, ResultsClassRowDto, ResultsDivisionRowDto, ResultsExamChoiceDto, ResultsRowCanDto, ResultsRowReasonsDto } from '@/api/dto/results';
import { requestNo } from '@/domain/approvals';
import { shortDate } from '@/domain/calendar';
import { classIndex } from '@/domain/school';
import { fullName } from '@/domain/students';
import {
  publishProblems,
  RESULT_PREVIEW_STUDENTS,
  RESULT_STATUS_LABELS,
  RESULTS_TEXTS,
  resultSettingsPreview,
  type ResultClassStatus,
  type ResultsErrorCode,
  type ResultStatus,
} from '@/domain/results';
import type { ExamRecord, MockDb, ResultPublicationRecord } from './db';
import { examSetupReady } from './examCore';
import { cellCovers } from './marksAccess';
import { classLabelById, classIsLocked, dayOf, divisionLabel, marksClassIds, opensOf, yearIsEditable, type MarksX } from './marksCore';
import {
  averagePercentOf,
  classResults,
  divisionResults,
  divisionStudents,
  dueOnOf,
  idxOf,
  isResultExam,
  newCache,
  pendingNosOf,
  plural,
  pubOf,
  pubsOfExam,
  resDenied,
  resErr,
  resultSettingsOf,
  seeingGuardians,
  termNameOf,
  whenText,
  divisionsOf,
  type DivStudent,
  type ResCache,
} from './resultCore';
import { resultViewDto, type ViewPub } from './resultView';

/**
 * The staff board of Flow 15c-1 (screen c1) and the preview (c2): one row per class with its divisions, the status of each, what the caller may do and why
 * not. The page never works a permission out (RS1 to RS3, RS21, RS25, RS26).
 */

const TRUSTEE_SUMMARY = 'Trustees see the class summary only.';

/* ---------- who ---------- */

export const isPrincipalX = (x: MarksX): boolean => x.acc.kind === 'principal';
/** The exam cell for the exam group (the Principal, the Vice Principal, a leader inside the scope and a named member). */
export const cellOfExam = (x: MarksX, e: ExamRecord): boolean => x.acc.cell && cellCovers(x.acc, e.groupId);
export const readsBoard = (x: MarksX): boolean => x.acc.cell || x.acc.kind === 'office' || x.acc.kind === 'trustee';

/** Result-type exams of the current year whose marks entry is open, locked or published that the caller may see. */
export function visibleResultExams(x: MarksX, yearId: string | undefined): ExamRecord[] {
  const { db } = x;
  return db.exams
    .filter((e) => e.schoolId === x.school.id && e.yearId === yearId && isResultExam(e) && (!!e.stage || opensOf(db, e.id).length > 0))
    .filter((e) => (x.acc.cell ? cellCovers(x.acc, e.groupId) : true))
    .sort((a, b) => a.termId.localeCompare(b.termId) || a.name.localeCompare(b.name) || a.groupId.localeCompare(b.groupId));
}

export const currentYearOf = (db: MockDb, schoolId: string) => db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');

/* ---------- one division of one exam ---------- */

export interface DivInfo {
  e: ExamRecord;
  classId: string;
  divisionId: string;
  label: string;
  students: DivStudent[];
  pub: ResultPublicationRecord | undefined;
  status: ResultStatus;
  locked: boolean;
  pending: string[];
  problems: { code: ResultsErrorCode; text: string }[];
}

export function divInfo(db: MockDb, e: ExamRecord, classId: string, divisionId: string, today: string, cache: ResCache, forSend = false): DivInfo {
  const idx = idxOf(db, e.yearId, cache);
  const students = divisionStudents(db, e, divisionId, idx, today);
  const pub = pubOf(db, e.id, divisionId);
  const status: ResultStatus = pub?.status ?? 'not_published';
  const locked = classIsLocked(db, e, classId);
  const pending = pendingNosOf(db, e, classId, divisionId);
  const problems = publishProblems({
    type: e.type,
    yearClosed: !yearIsEditable(db, e),
    setupReady: examSetupReady(db, e).ok,
    locked,
    pendingChangeNos: pending,
    status,
    students: students.length,
    ...(forSend ? { forSend: true } : {}),
  });
  return { e, classId, divisionId, label: divisionLabel(db, divisionId), students, pub, status, locked, pending, problems };
}

/** The divisions with students of a class of the exam. */
export function classDivInfos(db: MockDb, e: ExamRecord, classId: string, today: string, cache: ResCache, forSend = false): DivInfo[] {
  return divisionsOf(db, e, classId)
    .map((d) => divInfo(db, e, classId, d.id, today, cache, forSend))
    .filter((i) => i.students.length > 0);
}

/* ---------- the exam picker ---------- */

export function examChoiceDto(db: MockDb, e: ExamRecord, today: string, cache: ResCache = newCache()): ResultsExamChoiceDto {
  const classes = marksClassIds(db, e);
  let locked = 0;
  let published = 0;
  for (const classId of classes) {
    if (classIsLocked(db, e, classId)) locked += 1;
    const divs = classDivInfos(db, e, classId, today, cache);
    if (divs.length > 0 && divs.every((d) => d.status === 'published')) published += 1;
  }
  const total = classes.length;
  const statusText = total > 0 && published === total ? 'Published' : published > 0 ? RESULTS_TEXTS.examPartly(published, total) : total > 0 && locked === total ? 'Locked' : 'Marks entry';
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    termName: termNameOf(db, e),
    classLabels: classes.map((c) => classLabelById(db, c)),
    lockedClasses: locked,
    totalClasses: total,
    publishedClasses: published,
    statusText,
  };
}

/* ---------- the rows ---------- */

const OPEN_STATUSES: readonly ResultStatus[] = ['not_published', 'withdrawn'];

function rowAccess(x: MarksX, i: DivInfo, approval: boolean, trusteeSeesStudents: boolean): { can: ResultsRowCanDto; reasons: ResultsRowReasonsDto } {
  const principal = isPrincipalX(x);
  const cell = cellOfExam(x, i.e);
  const first = i.problems[0]?.text ?? null;
  const open = OPEN_STATUSES.includes(i.status);
  const ready = i.problems.length === 0;
  const sendProblems = publishProblems({ type: i.e.type, yearClosed: !yearIsEditable(x.db, i.e), setupReady: examSetupReady(x.db, i.e).ok, locked: i.locked, pendingChangeNos: i.pending, status: i.status, students: i.students.length, forSend: true });
  const lockText = x.lock ? x.lock.message : null;
  const can: ResultsRowCanDto = { preview: false, send: false, publish: false, schedule: false, cancelSchedule: false, withdraw: false, tracker: false, corrections: false };
  const reasons: ResultsRowReasonsDto = { send: null, publish: null, schedule: null, withdraw: null, preview: null };
  // preview (c2)
  const mayPreview = principal || cell || x.acc.kind === 'office' || (x.acc.kind === 'trustee' && trusteeSeesStudents);
  if (!mayPreview) reasons.preview = x.acc.kind === 'trustee' ? TRUSTEE_SUMMARY : null;
  else if (!i.locked) reasons.preview = RESULTS_TEXTS.notLocked;
  else can.preview = true;
  // send, publish and schedule
  const blockedHere = lockText ?? first;
  if (cell && !principal && approval) {
    if (open) {
      const why = lockText ?? sendProblems[0]?.text ?? null;
      if (why === null) can.send = true;
      else reasons.send = why;
    }
  } else if (principal || (cell && !approval)) {
    if (open) {
      if (blockedHere === null) can.publish = true;
      else reasons.publish = blockedHere;
    } else if (i.status === 'scheduled' && principal) {
      if (lockText) reasons.publish = lockText;
      else can.publish = true;
    } else if (i.status === 'awaiting' && principal) reasons.publish = 'Decide the request in Approvals.';
  }
  if (principal) {
    if ((open && blockedHere === null) || i.status === 'scheduled') can.schedule = !lockText;
    else if (open) reasons.schedule = blockedHere;
    can.cancelSchedule = i.status === 'scheduled' && !lockText;
    if (i.status === 'published') {
      if (lockText) reasons.withdraw = lockText;
      else can.withdraw = true;
    }
  } else if (cell && i.status === 'published') reasons.withdraw = RESULTS_TEXTS.principalOnlyWithdraw;
  else if (cell && !principal && i.status === 'scheduled') reasons.schedule = RESULTS_TEXTS.principalOnlySchedule;
  void ready;
  can.tracker = i.status === 'published' && (cell || (x.acc.kind === 'trustee' && trusteeSeesStudents));
  can.corrections = !!i.pub && i.pub.version >= 1 && (principal || cell);
  return { can, reasons };
}

function divisionRow(x: MarksX, i: DivInfo, cache: ResCache): ResultsDivisionRowDto {
  const { db } = x;
  const settings = resultSettingsOf(db, x.school.id);
  const { can, reasons } = rowAccess(x, i, settings.approvalRequired, settings.trusteeSeesStudents);
  const pub = i.pub;
  const open = OPEN_STATUSES.includes(i.status);
  const held = i.status === 'scheduled' && i.pending.length > 0;
  const req = pub?.requestId ? db.approvalRequests.find((r) => r.id === pub.requestId) : undefined;
  const seeAverages = x.acc.seeAverages && i.locked;
  const res = i.locked ? divisionResults(db, i.e, i.divisionId, x.today, cache) : null;
  const seeing = i.students.filter((s) => seeingGuardians(db, s.st).length > 0);
  const published = i.status === 'published' && !!pub;
  const seen = published ? seeing.filter((s) => db.resultViews.some((v) => v.publicationId === pub.id && v.version === pub.version && v.studentId === s.st.id && v.viewer === 'guardian')).length : 0;
  const acknowledged = published ? i.students.filter((s) => db.resultAcks.some((a) => a.publicationId === pub.id && a.version === pub.version && a.studentId === s.st.id)).length : 0;
  const withdrawnBy = pub?.withdrawn ? (db.people.find((p) => p.id === pub.withdrawn?.by)?.name ?? null) : null;
  return {
    publicationId: pub?.id ?? null,
    divisionId: i.divisionId,
    label: i.label,
    classId: i.classId,
    students: i.students.length,
    status: i.status,
    statusLabel: RESULT_STATUS_LABELS[i.status],
    held,
    heldText: held ? RESULTS_TEXTS.held : null,
    scheduledAt: i.status === 'scheduled' ? (pub?.scheduledAt ?? null) : null,
    scheduledText: i.status === 'scheduled' && pub?.scheduledAt ? RESULTS_TEXTS.scheduledFor(whenText(pub.scheduledAt)) : null,
    publishedAt: pub?.publishedAt ?? null,
    publishedByName: pub?.publishedBy ? (db.people.find((p) => p.id === pub.publishedBy)?.name ?? null) : null,
    version: pub?.version ?? 0,
    requestId: i.status === 'awaiting' ? (pub?.requestId ?? null) : null,
    requestNo: i.status === 'awaiting' && req ? requestNo(req.seq) : null,
    rejectedNote: open ? (pub?.rejectedNote ?? null) : null,
    withdrawnAt: pub?.withdrawn?.at ?? null,
    withdrawnByName: withdrawnBy,
    withdrawnReason: pub?.withdrawn?.reason ?? null,
    locked: i.locked,
    blockedReason: open ? (x.lock ? x.lock.message : (i.problems[0]?.text ?? null)) : null,
    pendingChangeNos: i.pending,
    averagePercent: seeAverages && res ? averagePercentOf(res.students) : null,
    belowPass: res ? res.students.filter((s) => s.figures.belowPass > 0).length : 0,
    seen,
    families: published ? seeing.length : 0,
    seenPercent: published && seeing.length > 0 ? Math.round((seen / seeing.length) * 100) : published ? 0 : null,
    acknowledged,
    corrections: pub ? db.resultCorrections.filter((c) => c.publicationId === pub.id).length : 0,
    can,
    reasons,
  };
}

const anyOf = <K extends keyof ResultsRowCanDto>(rows: readonly ResultsDivisionRowDto[], k: K): boolean => rows.some((r) => r.can[k]);

function classRow(x: MarksX, e: ExamRecord, classId: string, cache: ResCache): ResultsClassRowDto | null {
  const { db } = x;
  const infos = classDivInfos(db, e, classId, x.today, cache);
  if (infos.length === 0) return null;
  const divisions = infos.map((i) => divisionRow(x, i, cache));
  const statuses = new Set(divisions.map((d) => d.status));
  const doneCount = divisions.filter((d) => d.status === 'published').length;
  let status: ResultClassStatus;
  let statusLabel: string;
  if (statuses.size === 1) {
    status = divisions[0]?.status as ResultStatus;
    statusLabel = RESULT_STATUS_LABELS[status as ResultStatus];
  } else {
    status = 'partly';
    statusLabel = doneCount > 0 ? RESULTS_TEXTS.partly(doneCount, divisions.length) : [...statuses].map((s) => RESULT_STATUS_LABELS[s]).join(', ');
  }
  const published = divisions.filter((d) => d.status === 'published');
  const res = divisions.every((d) => d.locked) ? classResults(db, e, classId, x.today, cache) : null;
  const seeAverages = x.acc.seeAverages && !!res;
  const percentSeen = published.reduce((n, d) => n + d.seen, 0);
  const families = published.reduce((n, d) => n + d.families, 0);
  const open = divisions.filter((d) => OPEN_STATUSES.includes(d.status));
  const publishable = open.some((d) => d.blockedReason === null);
  const classLocked = classIsLocked(db, e, classId);
  let blockedReason: string | null = null;
  if (open.length > 0 && !publishable) {
    const nos = [...new Set(open.flatMap((d) => d.pendingChangeNos))];
    blockedReason = !classLocked ? RESULTS_TEXTS.notLocked : nos.length > 0 ? RESULTS_TEXTS.changePending(nos.join(', ')) : (open[0]?.blockedReason ?? null);
  }
  const reasonOf = (k: keyof ResultsRowReasonsDto): string | null => divisions.find((d) => d.reasons[k] !== null)?.reasons[k] ?? null;
  const can: ResultsRowCanDto = {
    preview: anyOf(divisions, 'preview'),
    send: anyOf(divisions, 'send'),
    publish: anyOf(divisions, 'publish'),
    schedule: anyOf(divisions, 'schedule'),
    cancelSchedule: anyOf(divisions, 'cancelSchedule'),
    withdraw: anyOf(divisions, 'withdraw'),
    tracker: anyOf(divisions, 'tracker'),
    corrections: anyOf(divisions, 'corrections'),
  };
  const reasons: ResultsRowReasonsDto = {
    send: can.send ? null : reasonOf('send'),
    publish: can.publish ? null : reasonOf('publish'),
    schedule: can.schedule ? null : reasonOf('schedule'),
    withdraw: can.withdraw ? null : reasonOf('withdraw'),
    preview: can.preview ? null : reasonOf('preview'),
  };
  return {
    classId,
    label: classLabelById(db, classId),
    status,
    statusLabel,
    students: divisions.reduce((n, d) => n + d.students, 0),
    averagePercent: seeAverages && res ? averagePercentOf(res.divisions.flatMap((d) => d.students)) : null,
    belowPass: divisions.reduce((n, d) => n + d.belowPass, 0),
    seenPercent: published.length > 0 ? (families > 0 ? Math.round((percentSeen / families) * 100) : 0) : null,
    acknowledged: divisions.reduce((n, d) => n + d.acknowledged, 0),
    locked: classLocked,
    blockedReason,
    divisions,
    can,
    reasons,
  };
}

/** Classes of the exam the board lists, in class order. */
export function boardClassRows(x: MarksX, e: ExamRecord, cache: ResCache): ResultsClassRowDto[] {
  return marksClassIds(x.db, e)
    .sort((a, b) => classIndex(x.db.classes.find((c) => c.id === a)?.key ?? '1') - classIndex(x.db.classes.find((c) => c.id === b)?.key ?? '1'))
    .map((classId) => classRow(x, e, classId, cache))
    .filter((r): r is ResultsClassRowDto => r !== null);
}

export function resultsBoardDto(x: MarksX, examId: string | undefined): ResultsBoardDto {
  const { db } = x;
  if (!readsBoard(x)) throw resDenied();
  const settings = resultSettingsOf(db, x.school.id);
  const year = currentYearOf(db, x.school.id);
  const yearLabel = year?.name ?? '';
  const cache = newCache();
  const exams = visibleResultExams(x, year?.id);
  const readOnlyReason = x.acc.kind === 'trustee' ? RESULTS_TEXTS.trusteeRead : x.acc.kind === 'office' ? RESULTS_TEXTS.officeRead : x.lock ? x.lock.message : null;
  const emptyCan = { publishAll: false, publishAllReason: null, publishAllCount: 0, settings: false, rechecks: false, export: false };
  if (exams.length === 0) {
    return { yearLabel, exams: [], exam: null, state: 'no_exam', stateText: 'No exam has results to publish yet.', classes: [], counts: { classes: 0, published: 0, scheduled: 0, awaiting: 0, notPublished: 0, withdrawn: 0 }, approvalRequired: settings.approvalRequired, rechecks: { open: 0, overdue: 0 }, can: emptyCan, readOnlyReason };
  }
  const choices = exams.map((e) => examChoiceDto(db, e, x.today, cache));
  const anyLocked = choices.some((c) => c.lockedClasses > 0);
  const chosen = exams.find((e) => e.id === examId) ?? exams.find((e) => choices.find((c) => c.id === e.id && c.lockedClasses > 0)) ?? (exams[0] as ExamRecord);
  const exam = choices.find((c) => c.id === chosen.id) as ResultsExamChoiceDto;
  const classes = boardClassRows(x, chosen, cache);
  const counts = { classes: classes.length, published: 0, scheduled: 0, awaiting: 0, notPublished: 0, withdrawn: 0 };
  for (const c of classes) {
    if (c.status === 'published') counts.published += 1;
    else if (c.status === 'scheduled') counts.scheduled += 1;
    else if (c.status === 'awaiting') counts.awaiting += 1;
    else if (c.status === 'withdrawn') counts.withdrawn += 1;
    else counts.notPublished += 1;
  }
  const principal = isPrincipalX(x);
  const publisher = principal || (x.acc.cell && !settings.approvalRequired);
  const publishAllCount = publisher ? classes.filter((c) => c.divisions.some((d) => OPEN_STATUSES.includes(d.status) && d.blockedReason === null)).length : 0;
  const rc = db.resultRechecks.filter((r) => r.schoolId === x.school.id && r.examId === chosen.id && r.status === 'open');
  const rechecks = { open: rc.length, overdue: rc.filter((r) => x.today > dueOnOf(db, r.schoolId, r.yearId, r.raisedAt)).length };
  return {
    yearLabel,
    exams: choices.map((c, i) => (exams[i]?.id === chosen.id ? c : c)).sort((a, b) => Number(b.id === chosen.id) - Number(a.id === chosen.id)),
    exam,
    state: anyLocked ? 'ok' : 'none_locked',
    stateText: anyLocked ? null : RESULTS_TEXTS.noExamLocked,
    classes,
    counts,
    approvalRequired: settings.approvalRequired,
    rechecks,
    can: {
      publishAll: publisher && publishAllCount > 0 && !x.lock,
      publishAllReason: publisher && publishAllCount === 0 ? RESULTS_ERRORS_NOTHING : null,
      publishAllCount,
      settings: x.acc.cell,
      rechecks: x.acc.cell,
      export: true,
    },
    readOnlyReason,
  };
}

const RESULTS_ERRORS_NOTHING = 'No class can be published now.';

/* ---------- c2: the preview ---------- */

export function previewDto(x: MarksX, q: { examId?: string | undefined; classId?: string | undefined; divisionId?: string | undefined; studentId?: string | undefined }): ResultPreviewDto {
  const { db } = x;
  const settings = resultSettingsOf(db, x.school.id);
  const mayPreview = isPrincipalX(x) || x.acc.cell || x.acc.kind === 'office' || (x.acc.kind === 'trustee' && settings.trusteeSeesStudents);
  if (!mayPreview) throw resDenied(x.acc.kind === 'trustee' ? TRUSTEE_SUMMARY : RESULTS_TEXTS.denied);
  const e = db.exams.find((v) => v.id === q.examId && v.schoolId === x.school.id);
  if (!e || !isResultExam(e) || (x.acc.cell && !cellCovers(x.acc, e.groupId))) throw resErr('NOT_FOUND');
  const cache = newCache();
  const classIds = marksClassIds(db, e);
  const classId = q.classId && classIds.includes(q.classId) ? q.classId : q.classId ? '' : (classIds.find((c) => classIsLocked(db, e, c)) ?? classIds[0] ?? '');
  if (!classId) throw resErr('NOT_FOUND');
  if (!classIsLocked(db, e, classId)) throw resErr('NOT_LOCKED');
  const divs = classDivInfos(db, e, classId, x.today, cache);
  const info = q.divisionId ? divs.find((d) => d.divisionId === q.divisionId) : divs[0];
  if (!info) throw resErr('NOT_FOUND');
  const student = q.studentId ? info.students.find((s) => s.st.id === q.studentId) : info.students[0];
  if (!student) throw resErr('NOT_FOUND');
  const standIn: ViewPub = { id: info.pub?.id ?? '', version: info.pub?.version ?? 0, publishedAt: info.pub?.publishedAt ?? x.now, status: 'published', classId, divisionId: info.divisionId };
  const view = resultViewDto({ db, school: x.school, now: x.now, today: x.today }, standIn, e, student.st, { kind: 'preview' }, cache);
  const lines = resultSettingsPreview(settings);
  const days = settings.recheckWindowDays;
  return {
    exam: examChoiceDto(db, e, x.today, cache),
    classLabel: classLabelById(db, classId),
    divisionLabel: info.label,
    student: { id: student.st.id, name: fullName(student.st), roll: student.roll },
    students: info.students.slice(0, RESULT_PREVIEW_STUDENTS).map((s) => ({ id: s.st.id, name: fullName(s.st), roll: s.roll })),
    divisions: divs.map((d) => ({ id: d.divisionId, label: d.label })),
    view,
    recheckLine: days === 0 ? RESULTS_TEXTS.recheckOff : RESULTS_TEXTS.recheckLine(days),
    settingsLine: lines.slice(0, 2).join(' '),
    canEditSettings: isPrincipalX(x),
  };
}

export { dayOf, plural, shortDate, pubsOfExam };
