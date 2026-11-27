import type {
  ResultCorrectionsDto,
  ResultPublishInputDto,
  ResultPublishResultDto,
  ResultScheduleInputDto,
  ResultScheduleResultDto,
  ResultSendInputDto,
  ResultSendResultDto,
  ResultSkippedDto,
  ResultWithdrawInputDto,
  ResultWithdrawResultDto,
  ResultsJobsResultDto,
} from '@/api/dto/results';
import { requestNo } from '@/domain/approvals';
import {
  RESULT_WITHDRAW_REASON_MAX,
  RESULT_WITHDRAW_REASON_MIN,
  RESULTS_TEXTS,
  scheduleMoment,
  scheduleProblem,
  type ResultsErrorCode,
} from '@/domain/results';
import { fullName } from '@/domain/students';
import { openRequestOf, raiseRequest, registerAction } from './approvalService';
import type { ApprovalRequestRecord, ExamRecord, MockDb, PersonRecord, ResultPublicationRecord, SchoolRecord, StudentRecord } from './db';
import { examCellPersons } from './examCore';
import { forbidden, HttpError } from './http';
import { principalsOf } from './leaveService';
import { cellCovers } from './marksAccess';
import {
  classIsLocked,
  classLabelById,
  dayOf,
  divisionLabel,
  marksClassIds,
  nameOfPerson,
  priorAnswer,
  rememberAnswer,
  requestKey,
  subjectNameOf,
  tellPerson,
  validRequestId,
  yearIsEditable,
  type MarksX,
} from './marksCore';
import { logEvent } from './services';
import { classDivInfos, divInfo, isPrincipalX, readsBoard, cellOfExam, type DivInfo } from './resultBoard';
import {
  averagePercentOf,
  divisionResults,
  divisionStudents,
  dueOnOf,
  ensurePub,
  idxOf,
  isResultExam,
  newCache,
  plural,
  pubById,
  pubsOfExam,
  receivingGuardians,
  resDenied,
  resErr,
  resultSettingsOf,
  whenText,
  type ResCache,
  type ResCtx,
} from './resultCore';
import { notifyStudents, releaseResultNotices, type NoticeSent } from './resultNotify';
import { sendOverdueAlert } from './resultRecheck';

/**
 * Sending, publishing, scheduling, withdrawing and correcting a result (Flow 15c-1, RS2 to RS6, RS17 to RS19) and the clock that releases what is due
 * (RS30). One publication is one exam and one division (RSD2); a class action acts on every division that is ready and lists the rest in `skipped`.
 */

/* ---------- the exam stage follows the divisions (RS19) ---------- */

/** `published` only when every division with students of every class of the exam is Published; back to `locked` when one is not. */
export function refreshStage(db: MockDb, e: ExamRecord, today: string, cache: ResCache = newCache()): void {
  const classes = marksClassIds(db, e);
  if (classes.length === 0) return;
  const all = classes.every((classId) => {
    const divs = classDivInfos(db, e, classId, today, cache);
    return divs.length > 0 && divs.every((d) => d.status === 'published');
  });
  if (all) e.stage = 'published';
  else if (e.stage === 'published') e.stage = classes.every((c) => classIsLocked(db, { ...e, stage: undefined } as ExamRecord, c)) ? 'locked' : 'marks_entry';
}

/* ---------- publishing one division ---------- */

const officePersons = (db: MockDb, schoolId: string): string[] => [...new Set(db.assignments.filter((a) => a.schoolId === schoolId && a.roleKey === 'administrative_officer').map((a) => a.personId))];

export interface Published {
  students: number;
  told: { app: number; whatsapp: number; sms: number; held: number };
}

/** Sets a division Published (RS6): version plus one, the app step at once, WhatsApp and SMS through the delivery engine (held in quiet hours). */
export function publishPub(c: ResCtx, e: ExamRecord, pub: ResultPublicationRecord, actorId: string, cache: ResCache = newCache()): Published {
  const { db } = c;
  const students = divisionStudents(db, e, pub.divisionId, idxOf(db, e.yearId, cache), c.today);
  pub.status = 'published';
  pub.version += 1;
  pub.publishedAt = c.now;
  pub.publishedBy = actorId;
  pub.students = students.length;
  delete pub.scheduledAt;
  delete pub.scheduledBy;
  delete pub.heldNotified;
  delete pub.requestId;
  delete pub.rejectedNote;
  delete pub.withdrawn;
  const again = db.resultNotices.some((n) => n.publicationId === pub.id && (n.kind === 'published' || n.kind === 'republished'));
  const sent: NoticeSent = notifyStudents(db, c.school, e, pub, again ? 'republished' : 'published', students.map((s) => s.st), c.now);
  const noReceiver = students.filter((s) => receivingGuardians(db, s.st).length === 0);
  pub.delivery = { app: sent.app, whatsapp: sent.whatsapp, sms: sent.sms, held: sent.held, failed: sent.failed, noReceiver: noReceiver.length };
  for (const s of noReceiver) for (const pid of officePersons(db, c.school.id)) tellPerson(db, pid, RESULTS_TEXTS.limitLastReceiver(fullName(s.st)));
  refreshStage(db, e, c.today, cache);
  logEvent('result_published', `${e.name} ${divisionLabel(db, pub.divisionId)} version ${pub.version}`, actorId);
  return { students: students.length, told: { app: sent.app, whatsapp: sent.whatsapp, sms: sent.sms, held: sent.held } };
}

/* ---------- targets of a class action ---------- */

interface Targets {
  ready: DivInfo[];
  skipped: ResultSkippedDto[];
  classIds: string[];
}

const skipOf = (i: DivInfo, p: { code: ResultsErrorCode; text: string }): ResultSkippedDto => ({
  classId: i.classId,
  divisionId: i.divisionId,
  label: i.label,
  code: p.code,
  text: p.text,
});

function examFor(x: MarksX, examId: unknown): ExamRecord {
  const e = typeof examId === 'string' ? x.db.exams.find((v) => v.id === examId && v.schoolId === x.school.id) : undefined;
  if (!e || !isResultExam(e)) throw resErr('NOT_FOUND');
  if (x.acc.cell && !cellCovers(x.acc, e.groupId)) throw resErr('NOT_FOUND');
  return e;
}

function targetsOf(x: MarksX, e: ExamRecord, i: { classId?: string | undefined; divisionId?: string | undefined; all?: boolean | undefined }, forSend: boolean, cache: ResCache): Targets {
  const classIds = i.all ? marksClassIds(x.db, e) : i.classId ? [i.classId] : [];
  if (!i.all && !i.classId) throw resErr('VALIDATION_ERROR', { fields: { classId: 'Choose a class, or Publish all.' } });
  if (!i.all && !marksClassIds(x.db, e).includes(i.classId as string)) throw resErr('NOT_FOUND');
  const ready: DivInfo[] = [];
  const skipped: ResultSkippedDto[] = [];
  for (const classId of classIds) {
    const infos = classDivInfos(x.db, e, classId, x.today, cache, forSend).filter((d) => !i.divisionId || d.divisionId === i.divisionId);
    if (i.divisionId && !i.all && infos.length === 0) throw resErr('NOT_FOUND');
    for (const info of infos) {
      const first = info.problems[0];
      if (!first) ready.push(info);
      // a Publish all lists only the reasons a person can act on: a locked, unpublished class that is blocked
      else if (!i.all || ['CHANGE_PENDING', 'SETUP_NOT_READY', 'YEAR_CLOSED'].includes(first.code)) skipped.push(skipOf(info, first));
    }
  }
  return { ready, skipped, classIds };
}

/** 409 for a call with nothing ready: the code of the first reason, `NOTHING_TO_PUBLISH` when the reasons differ. */
function nothingReady(x: MarksX, e: ExamRecord, t: Targets, single: boolean, cache: ResCache, forSend: boolean, i: { classId?: string | undefined; divisionId?: string | undefined; all?: boolean | undefined }): HttpError {
  const all: ResultSkippedDto[] = [];
  for (const classId of t.classIds) for (const info of classDivInfos(x.db, e, classId, x.today, cache, forSend).filter((d) => !i.divisionId || d.divisionId === i.divisionId)) if (info.problems[0]) all.push(skipOf(info, info.problems[0]));
  const codes = new Set(all.map((s) => s.code));
  const code: ResultsErrorCode = single && codes.size === 1 ? (all[0]?.code as ResultsErrorCode) : 'NOTHING_TO_PUBLISH';
  const text = code === 'NOTHING_TO_PUBLISH' ? RESULTS_TEXTS.noExamLocked && 'No class can be published now.' : (all[0]?.text ?? 'No class can be published now.');
  const pending = t.classIds.flatMap((classId) =>
    classDivInfos(x.db, e, classId, x.today, cache, forSend)
      .filter((d) => d.pending.length > 0 && (!i.divisionId || d.divisionId === i.divisionId))
      .map((d) => ({ divisionId: d.divisionId, label: d.label, requestNos: d.pending })),
  );
  return resErr(code, { message: text, ...(pending.length > 0 ? { details: { divisions: pending } } : {}) });
}

const labelOfTargets = (x: MarksX, ready: readonly DivInfo[], classId?: string, divisionId?: string): string => {
  const cls = classId ? classLabelById(x.db, classId) : '';
  if (divisionId && ready[0]) return `${cls}, ${ready[0].label}`;
  return cls;
};

/* ---------- send for approval (RS4) ---------- */

export function sendResults(x: MarksX, input: Partial<ResultSendInputDto>): ResultSendResultDto {
  const { db } = x;
  const settings = resultSettingsOf(db, x.school.id);
  if (isPrincipalX(x)) throw resDenied(RESULTS_TEXTS.principalNoSend);
  if (!x.acc.cell) throw resDenied();
  if (!settings.approvalRequired) throw resDenied(RESULTS_TEXTS.principalNoSend);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const e = examFor(x, input.examId);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rsend', e.id, requestId);
  const prior = priorAnswer<ResultSendResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  const cache = newCache();
  const args = { classId: input.classId, divisionId: input.divisionId };
  const t = targetsOf(x, e, args, true, cache);
  if (t.ready.length === 0) throw nothingReady(x, e, t, true, cache, true, args);
  const pubs = t.ready.map((i) => ensurePub(db, e, i.classId, i.divisionId));
  const students = t.ready.reduce((n, i) => n + i.students.length, 0);
  const results = t.ready.flatMap((i) => divisionResults(db, e, i.divisionId, x.today, cache).students);
  const classLabel = classLabelById(db, input.classId as string);
  const label = labelOfTargets(x, t.ready, input.classId, input.divisionId);
  const average = averagePercentOf(results);
  const below = results.filter((s) => s.figures.belowPass > 0).length;
  const detail = [
    `Exam: ${e.name}`,
    `Class: ${classLabel}${t.ready.length > 0 ? `, ${t.ready.map((i) => i.label).join(', ')}` : ''}`,
    `Students: ${students}`,
    `Average: ${average === null ? '-' : `${average}%`}`,
    `Below pass mark: ${below}`,
  ].join('\n');
  const req = raiseRequest(
    db,
    {
      orgId: x.school.orgId,
      action: 'result_publish',
      schoolId: x.school.id,
      recordKind: 'result_publish',
      recordId: (pubs[0] as ResultPublicationRecord).id,
      amount: 0,
      title: RESULTS_TEXTS.publishTitle(e.name, label),
      detail,
      maker: x.person,
      payload: { examId: e.id, classId: input.classId as string, divisionId: input.divisionId ?? null, publicationIds: pubs.map((p) => p.id) },
    },
    x.now,
    x.today,
  );
  for (const p of pubs) {
    p.status = 'awaiting';
    p.requestId = req.id;
    delete p.rejectedNote;
  }
  for (const pid of principalsOf(db, x.school.id, x.today)) if (pid !== x.person.id) tellPerson(db, pid, RESULTS_TEXTS.notifyPublishRaised(e.name, label, students));
  logEvent('result_sent', `${requestNo(req.seq)} ${e.name} ${label}`, x.person.id);
  const answer: ResultSendResultDto = {
    requestId: req.id,
    requestNo: requestNo(req.seq),
    label,
    divisions: pubs.length,
    students,
    skipped: t.skipped,
    duplicate: false,
    message: RESULTS_TEXTS.sentToPrincipal(requestNo(req.seq)),
  };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

/* ---------- publish and schedule (RS3, RS5, RS6) ---------- */

function checkAt(at: unknown, now: number): { date: string; time: string } | null {
  if (at === undefined || at === null) return null;
  const v = at as { date?: unknown; time?: unknown };
  const moment = { date: typeof v.date === 'string' ? v.date : '', time: typeof v.time === 'string' ? v.time : '' };
  const problem = scheduleProblem(moment, now);
  if (problem) throw resErr(scheduleMoment(moment) === null ? 'VALIDATION_ERROR' : 'TIME_IN_PAST', { message: problem, fields: { at: problem } });
  return moment;
}

export function publishResults(x: MarksX, input: Partial<ResultPublishInputDto>): ResultPublishResultDto {
  const { db } = x;
  const settings = resultSettingsOf(db, x.school.id);
  const principal = isPrincipalX(x);
  if (!x.acc.cell) throw resDenied(x.acc.kind === 'trustee' ? RESULTS_TEXTS.trusteeRead : x.acc.kind === 'office' ? RESULTS_TEXTS.officeRead : RESULTS_TEXTS.denied);
  if (!principal && settings.approvalRequired) throw resDenied(RESULTS_TEXTS.principalOnlyPublish);
  if (!principal && input.at) throw resDenied(RESULTS_TEXTS.principalOnlySchedule);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const e = examFor(x, input.examId);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rpublish', e.id, requestId);
  const prior = priorAnswer<ResultPublishResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (!!input.classId === !!input.all) throw resErr('VALIDATION_ERROR', { fields: { classId: 'Choose one class, or Publish all.' } });
  const at = checkAt(input.at, x.now);
  const cache = newCache();
  const args = { classId: input.classId, divisionId: input.divisionId, all: input.all === true };
  const t = targetsOf(x, e, args, false, cache);
  if (t.ready.length === 0) throw nothingReady(x, e, t, !input.all, cache, false, args);
  const classes = new Set(t.ready.map((i) => i.classId)).size;
  const students = t.ready.reduce((n, i) => n + i.students.length, 0);
  const label = input.all ? '' : labelOfTargets(x, t.ready, input.classId, input.divisionId);
  if (at) {
    const when = scheduleMoment(at) as number;
    for (const i of t.ready) {
      const pub = ensurePub(db, e, i.classId, i.divisionId);
      pub.status = 'scheduled';
      pub.scheduledAt = when;
      pub.scheduledBy = x.person.id;
      delete pub.heldNotified;
      delete pub.rejectedNote;
    }
    const text = RESULTS_TEXTS.scheduledFor(whenText(when));
    logEvent('result_scheduled', `${e.name} ${label || 'all classes'} ${whenText(when)}`, x.person.id);
    const answer: ResultPublishResultDto = {
      examId: e.id,
      divisions: t.ready.length,
      classes,
      students,
      scheduled: true,
      scheduledText: text,
      skipped: t.skipped,
      told: { app: 0, whatsapp: 0, sms: 0, held: 0 },
      duplicate: false,
      message: RESULTS_TEXTS.publishedLater(whenText(when)),
    };
    rememberAnswer(db, x.school.id, key, answer, x.now);
    return answer;
  }
  const told = { app: 0, whatsapp: 0, sms: 0, held: 0 };
  const ctx: ResCtx = { db, school: x.school, now: x.now, today: x.today };
  for (const i of t.ready) {
    const pub = ensurePub(db, e, i.classId, i.divisionId);
    const r = publishPub(ctx, e, pub, x.person.id, cache);
    told.app += r.told.app;
    told.whatsapp += r.told.whatsapp;
    told.sms += r.told.sms;
    told.held += r.told.held;
  }
  const answer: ResultPublishResultDto = {
    examId: e.id,
    divisions: t.ready.length,
    classes,
    students,
    scheduled: false,
    scheduledText: null,
    skipped: t.skipped,
    told,
    duplicate: false,
    message: input.all || classes > 1 ? RESULTS_TEXTS.publishedAll(classes) : RESULTS_TEXTS.publishedOne(label),
  };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

function pubFor(x: MarksX, pid: string | undefined): { pub: ResultPublicationRecord; e: ExamRecord } {
  const pub = pubById(x.db, x.school.id, pid);
  const e = pub ? x.db.exams.find((v) => v.id === pub.examId) : undefined;
  if (!pub || !e) throw resErr('NOT_FOUND');
  if (x.acc.cell && !cellCovers(x.acc, e.groupId)) throw resErr('NOT_FOUND');
  return { pub, e };
}

function needPrincipal(x: MarksX, text: string): void {
  if (!readsBoard(x)) throw resDenied();
  if (!isPrincipalX(x)) throw resDenied(text);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
}

export function schedulePublication(x: MarksX, pid: string | undefined, input: Partial<ResultScheduleInputDto>): ResultScheduleResultDto {
  const { db } = x;
  needPrincipal(x, RESULTS_TEXTS.principalOnlySchedule);
  const { pub, e } = pubFor(x, pid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rschedule', pub.id, requestId);
  const prior = priorAnswer<ResultScheduleResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (pub.status !== 'scheduled') throw resErr('NOT_SCHEDULED');
  const at = checkAt(input.at ?? { date: '', time: '' }, x.now);
  const when = scheduleMoment(at as { date: string; time: string }) as number;
  pub.scheduledAt = when;
  pub.scheduledBy = x.person.id;
  delete pub.heldNotified;
  logEvent('result_rescheduled', `${e.name} ${divisionLabel(db, pub.divisionId)} ${whenText(when)}`, x.person.id);
  const answer: ResultScheduleResultDto = { publicationId: pub.id, status: pub.status, scheduledText: RESULTS_TEXTS.scheduledFor(whenText(when)), duplicate: false, message: RESULTS_TEXTS.scheduleChanged(whenText(when)) };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

export function cancelSchedule(x: MarksX, pid: string | undefined, input: { clientRequestId?: unknown }): ResultScheduleResultDto {
  const { db } = x;
  needPrincipal(x, RESULTS_TEXTS.principalOnlySchedule);
  const { pub, e } = pubFor(x, pid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rcancel', pub.id, requestId);
  const prior = priorAnswer<ResultScheduleResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (pub.status !== 'scheduled') throw resErr('NOT_SCHEDULED');
  pub.status = 'not_published';
  delete pub.scheduledAt;
  delete pub.scheduledBy;
  delete pub.heldNotified;
  logEvent('result_schedule_cancelled', `${e.name} ${divisionLabel(db, pub.divisionId)}`, x.person.id);
  const answer: ResultScheduleResultDto = { publicationId: pub.id, status: pub.status, scheduledText: null, duplicate: false, message: RESULTS_TEXTS.scheduleCancelled };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

/* ---------- withdraw and the corrections log (RS18, RS17) ---------- */

export function withdrawPublication(x: MarksX, pid: string | undefined, input: Partial<ResultWithdrawInputDto>): ResultWithdrawResultDto {
  const { db } = x;
  needPrincipal(x, RESULTS_TEXTS.principalOnlyWithdraw);
  const { pub, e } = pubFor(x, pid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rwithdraw', pub.id, requestId);
  const prior = priorAnswer<ResultWithdrawResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < RESULT_WITHDRAW_REASON_MIN || reason.length > RESULT_WITHDRAW_REASON_MAX) throw resErr('REASON_REQUIRED', { message: RESULTS_TEXTS.withdrawReasonNeeded, fields: { reason: RESULTS_TEXTS.withdrawReasonNeeded } });
  if (pub.status !== 'published') throw resErr('NOT_PUBLISHED');
  pub.status = 'withdrawn';
  pub.withdrawn = { at: x.now, by: x.person.id, reason };
  const cache = newCache();
  const students = divisionStudents(db, e, pub.divisionId, idxOf(db, e.yearId, cache), x.today).map((s) => s.st);
  const sent = notifyStudents(db, x.school, e, pub, 'withdrawn', students, x.now);
  refreshStage(db, e, x.today, cache);
  const label = divisionLabel(db, pub.divisionId);
  logEvent('result_withdrawn', `${e.name} ${label}: ${reason}`, x.person.id);
  const answer: ResultWithdrawResultDto = { publicationId: pub.id, label, told: sent.app, reportCardWarning: null, duplicate: false, message: RESULTS_TEXTS.withdrawn(label) };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

export function correctionsDto(x: MarksX, pid: string | undefined): ResultCorrectionsDto {
  const { db } = x;
  if (!isPrincipalX(x) && !x.acc.cell) throw resDenied();
  const { pub } = pubFor(x, pid);
  const items = db.resultCorrections
    .filter((c) => c.publicationId === pub.id)
    .sort((a, b) => b.at - a.at)
    .map((c) => {
      const st = db.students.find((s) => s.id === c.studentId);
      const req = c.requestId ? db.approvalRequests.find((r) => r.id === c.requestId) : undefined;
      return {
        id: c.id,
        at: c.at,
        kind: c.kind,
        studentName: st ? fullName(st) : '',
        subjectName: subjectNameOf(db, c.subjectId),
        oldText: c.oldText,
        newText: c.newText,
        reason: c.reason,
        requestNo: req ? requestNo(req.seq) : null,
        byName: c.by,
      };
    });
  return { publicationId: pub.id, label: divisionLabel(db, pub.divisionId), items, reissueNeeded: false };
}

/** The 15b seam (RS17): a mark of a Published division was changed; log it and tell the family once per student and day. */
export function recordMarkCorrection(
  db: MockDb,
  e: ExamRecord,
  c: { divisionId: string; studentId: string; subjectId: string; oldText: string; newText: string; reason: string; request: ApprovalRequestRecord; byName: string; now: number },
): void {
  const pub = db.resultPublications.find((p) => p.examId === e.id && p.divisionId === c.divisionId);
  if (!pub || pub.status !== 'published') return;
  const school = db.schools.find((s) => s.id === e.schoolId);
  if (!school) return;
  db.resultCorrections.push({
    id: `rcr_${db.resultCorrections.length + 1}_${c.now}`,
    schoolId: e.schoolId,
    publicationId: pub.id,
    kind: 'mark',
    studentId: c.studentId,
    subjectId: c.subjectId,
    oldText: c.oldText,
    newText: c.newText,
    reason: c.reason,
    requestId: c.request.id,
    by: c.byName,
    at: c.now,
  });
  const st = db.students.find((s) => s.id === c.studentId);
  if (!st) return;
  const today = dayOf(c.now);
  if (db.resultNotices.some((n) => n.kind === 'updated' && n.publicationId === pub.id && n.studentIds.includes(st.id) && dayOf(n.at) === today)) return;
  notifyStudents(db, school, e, pub, 'updated', [st], c.now);
  logEvent('result_corrected', `${e.name} ${fullName(st)}: ${c.oldText} to ${c.newText}`);
}

/** RSD22: unlocking a class returns its Awaiting and Scheduled divisions to Not published; the request is closed by the system and the maker is told. */
export function onClassUnlocked(db: MockDb, e: ExamRecord, classId: string, now: number): void {
  for (const p of db.resultPublications) {
    if (p.examId !== e.id || p.classId !== classId || (p.status !== 'awaiting' && p.status !== 'scheduled')) continue;
    const req = p.requestId ? db.approvalRequests.find((r) => r.id === p.requestId) : undefined;
    p.status = 'not_published';
    delete p.scheduledAt;
    delete p.scheduledBy;
    delete p.heldNotified;
    delete p.requestId;
    if (req && (req.status === 'Pending' || req.status === 'Info requested')) {
      req.status = 'Withdrawn';
      req.updatedAt = now;
      req.history.push({ id: `rh_${req.history.length + 1}_${now}`, kind: 'Withdrawn', actorId: 'system', actorName: 'Campusly', at: now, note: 'The class was unlocked' });
      tellPerson(db, req.makerId, `Publish request ${requestNo(req.seq)} was closed: the class was unlocked.`);
    }
  }
}

/* ---------- the approvals actions ---------- */

interface PublishPayload {
  examId: string;
  classId: string;
  divisionId: string | null;
  publicationIds: string[];
}

export const publishPayloadOf = (r: ApprovalRequestRecord): PublishPayload | null => {
  const p = r.payload as unknown as PublishPayload | undefined;
  return p && typeof p.examId === 'string' && Array.isArray(p.publicationIds) ? p : null;
};

const awaitingOf = (db: MockDb, r: ApprovalRequestRecord): ResultPublicationRecord[] => {
  const p = publishPayloadOf(r);
  return p ? db.resultPublications.filter((x) => p.publicationIds.includes(x.id) && x.status === 'awaiting' && x.requestId === r.id) : [];
};

/** Why the divisions of an `awaiting` request cannot be published now, or null when at least one can. */
export function publishRequestProblem(db: MockDb, r: ApprovalRequestRecord, today: string): string | null {
  const p = publishPayloadOf(r);
  if (!p) return 'This request no longer exists.';
  const e = db.exams.find((v) => v.id === p.examId);
  if (!e) return 'This exam no longer exists.';
  const rows = awaitingOf(db, r);
  if (rows.length === 0) return 'This request is not waiting for a decision any more.';
  const cache = newCache();
  const ready = rows.some((row) => divInfo(db, e, row.classId, row.divisionId, today, cache).problems.filter((q) => q.code !== 'ALREADY_AWAITING').length === 0);
  return ready ? null : 'Nothing in this request can be published now.';
}

export function publishRequestLines(db: MockDb, r: ApprovalRequestRecord): { label: string; text: string }[] {
  const p = publishPayloadOf(r);
  const e = p ? db.exams.find((v) => v.id === p.examId) : undefined;
  if (!p || !e) return [];
  const divs = p.publicationIds.map((id) => db.resultPublications.find((x) => x.id === id)).filter((x): x is ResultPublicationRecord => !!x);
  return [
    { label: 'Exam', text: e.name },
    { label: 'Class', text: `${classLabelById(db, p.classId)}${divs.length > 0 ? `, ${divs.map((d) => divisionLabel(db, d.divisionId)).join(', ')}` : ''}` },
    { label: 'Students', text: String(divs.reduce((n, d) => n + d.students, 0) || (r.detail.match(/Students: (\d+)/)?.[1] ?? '')) },
    { label: 'Asked by', text: r.makerName },
  ];
}

registerAction('result_publish', {
  apply(db, req, now, actor) {
    const p = publishPayloadOf(req);
    const e = p ? db.exams.find((v) => v.id === p.examId) : undefined;
    const school = e ? db.schools.find((s) => s.id === e.schoolId) : undefined;
    if (!p || !e || !school) throw new HttpError(409, 'NOT_FOUND', 'This exam no longer exists.');
    const today = dayOf(now);
    const rows = awaitingOf(db, req);
    const cache = newCache();
    const readyRows: ResultPublicationRecord[] = [];
    const left: string[] = [];
    for (const row of rows) {
      const info = divInfo(db, e, row.classId, row.divisionId, today, cache);
      if (info.problems.filter((q) => q.code !== 'ALREADY_AWAITING').length === 0) readyRows.push(row);
      else left.push(`${info.label}: ${info.problems.find((q) => q.code !== 'ALREADY_AWAITING')?.text ?? ''}`);
    }
    if (readyRows.length === 0) throw new HttpError(409, 'NOTHING_TO_PUBLISH', 'Nothing in this request can be published now.');
    const at = (req.payload as { publishAt?: { date: string; time: string } } | undefined)?.publishAt;
    let when: number | null = null;
    if (at) {
      const problem = scheduleProblem(at, now);
      if (problem) throw new HttpError(400, 'TIME_IN_PAST', problem, { details: {}, fields: { publishAt: problem } });
      when = scheduleMoment(at);
    }
    const ctx: ResCtx = { db, school, now, today };
    for (const row of readyRows) {
      delete row.requestId;
      if (when !== null) {
        row.status = 'scheduled';
        row.scheduledAt = when;
        row.scheduledBy = actor.id;
        delete row.heldNotified;
      } else publishPub(ctx, e, row, actor.id, cache);
    }
    for (const row of rows) {
      if (readyRows.includes(row)) continue;
      row.status = 'not_published';
      delete row.requestId;
    }
    if (left.length > 0) {
      req.detail = `${req.detail}\nNot published: ${left.join('; ')}`;
      tellPerson(db, req.makerId, `${RESULTS_TEXTS.notifyPublishRejected(classLabelById(db, p.classId), left.join('; '))}`);
    }
    logEvent('result_approved', `${requestNo(req.seq)} ${e.name} ${when !== null ? 'scheduled' : 'published'}`, actor.id);
  },
  closed(db, req, kind, now) {
    const p = publishPayloadOf(req);
    const e = p ? db.exams.find((v) => v.id === p.examId) : undefined;
    const rows = awaitingOf(db, req);
    const last = [...req.history].reverse().find((h) => h.kind === kind);
    const note = last?.note ?? '';
    for (const row of rows) {
      row.status = 'not_published';
      delete row.requestId;
      if (kind === 'Rejected') row.rejectedNote = RESULTS_TEXTS.rejected(note);
    }
    if (kind === 'Rejected' && p) tellPerson(db, req.makerId, RESULTS_TEXTS.notifyPublishRejected(classLabelById(db, p.classId), note));
    logEvent('result_request_closed', `${requestNo(req.seq)} ${kind}${e ? ` ${e.name}` : ''} ${dayOf(now)}`);
  },
});

/* ---------- the clock (RS5, RS30) ---------- */

export interface ResultJobCounts {
  released: number;
  held: number;
  overdueAlerts: number;
  copiesReleased: number;
}

/** Publishes the due schedules, holds the ones a marks change stopped, sends the day's overdue alert and releases held copies. Safe at every read. */
export function tickResultJobs(db: MockDb, school: SchoolRecord, now: number, today: string): ResultJobCounts {
  const out: ResultJobCounts = { released: 0, held: 0, overdueAlerts: 0, copiesReleased: 0 };
  const cache = newCache();
  const ctx: ResCtx = { db, school, now, today };
  for (const pub of db.resultPublications) {
    if (pub.schoolId !== school.id || pub.status !== 'scheduled' || pub.scheduledAt === undefined || pub.scheduledAt > now) continue;
    const e = db.exams.find((v) => v.id === pub.examId);
    if (!e) continue;
    const info = divInfo(db, e, pub.classId, pub.divisionId, today, cache);
    if (info.pending.length > 0) {
      out.held += 1;
      if (!pub.heldNotified) {
        pub.heldNotified = true;
        const text = RESULTS_TEXTS.notifyPublishHeld(e.name, classLabelById(db, pub.classId));
        const told = new Set<string>(examCellPersons(db, school, e.groupId, today).map((p) => p.id));
        for (const pid of principalsOf(db, school.id, today)) told.add(pid);
        for (const pid of told) tellPerson(db, pid, text);
        logEvent('result_held', `${e.name} ${divisionLabel(db, pub.divisionId)}: ${info.pending.join(', ')}`);
      }
      continue;
    }
    if (info.problems.some((q) => q.code === 'NOT_LOCKED' || q.code === 'YEAR_CLOSED' || q.code === 'SETUP_NOT_READY')) continue;
    publishPub(ctx, e, pub, pub.scheduledBy ?? '', cache);
    out.released += 1;
  }
  out.overdueAlerts = sendOverdueAlert(db, school, today);
  out.copiesReleased = releaseResultNotices(db, school, now);
  const rec = db.resultJobs.find((j) => j.schoolId === school.id);
  if (rec) rec.lastJobsAt = now;
  else db.resultJobs.push({ schoolId: school.id, lastJobsAt: now, overdueAlertOn: null });
  return out;
}

export function runResultJobs(x: MarksX): ResultsJobsResultDto {
  if (!x.acc.cell) throw resDenied();
  const r = tickResultJobs(x.db, x.school, x.now, x.today);
  const parts: string[] = [];
  if (r.released > 0) parts.push(`${r.released} scheduled ${plural(r.released, 'result', 'results')} published`);
  if (r.held > 0) parts.push(`${r.held} on hold: a marks change is waiting`);
  if (r.overdueAlerts > 0) parts.push(`${r.overdueAlerts} overdue re-check ${plural(r.overdueAlerts, 'alert', 'alerts')} sent`);
  if (r.copiesReleased > 0) parts.push(`${r.copiesReleased} held ${plural(r.copiesReleased, 'message', 'messages')} sent`);
  return { message: parts.length > 0 ? `${parts.join(', ')}.` : 'Nothing to do now.', released: r.released, held: r.held, overdueAlerts: r.overdueAlerts, copiesReleased: r.copiesReleased };
}

export { cellOfExam, divisionResults, dueOnOf, nameOfPerson, openRequestOf, pubsOfExam };
export type { PersonRecord, StudentRecord };
