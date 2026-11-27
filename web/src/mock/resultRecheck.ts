import type {
  RecheckReassignInputDto,
  RecheckReassignResultDto,
  RecheckReplyInputDto,
  RecheckReplyResultDto,
  RecheckRowDto,
  RechecksDto,
  ResultRecheckInputDto,
  ResultRecheckResultDto,
  ResultsPersonDto,
} from '@/api/dto/results';
import { requestNo } from '@/domain/approvals';
import { shortDate } from '@/domain/calendar';
import { markText } from '@/domain/examGrading';
import { MARK_SHEET_PART_LABELS } from '@/domain/marks';
import {
  RECHECK_PAGE,
  RECHECK_REASON_MAX,
  RECHECK_REASON_MIN,
  RECHECK_REPLY_MAX,
  RECHECK_REPLY_MIN,
  RESULT_CODE_TEXT,
  RESULTS_TEXTS,
  recheckWindow,
  type RecheckFilter,
} from '@/domain/results';
import { fullName } from '@/domain/students';
import { id } from '@/lib/ids';
import type { ApprovalRequestRecord, ExamRecord, GuardianRecord, MockDb, ResultPublicationRecord, ResultRecheckRecord, StudentRecord } from './db';
import { examCellPersons } from './examCore';
import { staffOfPerson } from './leaveService';
import { forbidden } from './http';
import { cellCovers } from './marksAccess';
import {
  classLabelById,
  dayOf,
  divisionLabel,
  nameOfPerson,
  ownerOf,
  priorAnswer,
  rememberAnswer,
  requestKey,
  sheetsOfExam,
  subjectNameOf,
  tellPerson,
  validRequestId,
  yearIsEditable,
  type MarksX,
} from './marksCore';
import { logEvent } from './services';
import { allocationsOn } from './syllabusCore';
import { examChoiceDto } from './resultBoard';
import {
  divisionResults,
  dueOnOf,
  newCache,
  plural,
  pubById,
  resDenied,
  resErr,
  resultSettingsOf,
  type ResCache,
  type ResCtx,
} from './resultCore';
import { notifyStudents } from './resultNotify';
import { principalsOf } from './leaveService';

/**
 * The re-check desk of Flow 15c-1 (RS15, RS16): a guardian asks, the subject teacher answers, the exam cell and the Principal see the school, hand a request on
 * and answer on behalf. A re-check is a check of adding up and entry; a mistake found goes through the 15b marks change. Re-checks belong to the publication
 * and survive a withdrawal (RSD7).
 */

export const recheckNo = (seq: number): string => `RC-${String(seq).padStart(4, '0')}`;

/** The first teacher allotted to the division and subject today, as a person id, or undefined (RSD15). */
export function assigneeOf(db: MockDb, divisionId: string, subjectId: string, today: string): string | undefined {
  for (const r of allocationsOn(db, divisionId, subjectId, today)) {
    const st = db.staff.find((s) => s.id === r.staffId);
    if (st && st.status !== 'left') return st.personId;
  }
  return undefined;
}

const person = (db: MockDb, personId: string | undefined): ResultsPersonDto | null => (personId ? { id: personId, name: nameOfPerson(db, personId) } : null);

export const isOverdue = (db: MockDb, r: ResultRecheckRecord, today: string): boolean => r.status === 'open' && today > dueOnOf(db, r.schoolId, r.yearId, r.raisedAt);

/* ---------- raising (the family) ---------- */

interface RaiseFamily {
  c: ResCtx;
  pub: ResultPublicationRecord;
  e: ExamRecord;
  st: StudentRecord;
  guardian: GuardianRecord;
}

export function raiseRecheck(f: RaiseFamily, input: Partial<ResultRecheckInputDto>): ResultRecheckResultDto {
  const { c, pub, e, st, guardian } = f;
  const { db } = c;
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('recheck', pub.id, `${st.id}:${requestId}`);
  const prior = priorAnswer<ResultRecheckResultDto>(db, c.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const year = db.academicYears.find((y) => y.id === e.yearId);
  if (!year || !yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (pub.status !== 'published') throw resErr('NOT_PUBLISHED');
  const settings = resultSettingsOf(db, c.school.id);
  const win = recheckWindow(dayOf(pub.publishedAt ?? c.now), settings.recheckWindowDays, c.today);
  if (win.state === 'off') throw resErr('RECHECK_OFF');
  if (win.state === 'closed') throw resErr('WINDOW_CLOSED', { message: RESULTS_TEXTS.recheckClosed(shortDate(win.lastDay as string)) });
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < RECHECK_REASON_MIN || reason.length > RECHECK_REASON_MAX) throw resErr('REASON_REQUIRED', { message: RESULTS_TEXTS.recheckReasonHint, fields: { reason: RESULTS_TEXTS.recheckReasonHint } });
  const subjectId = typeof input.subjectId === 'string' ? input.subjectId : '';
  const cache = newCache();
  const mine = divisionResults(db, e, pub.divisionId, c.today, cache).byId.get(st.id);
  if (!mine || !mine.figures.subjects.some((s) => s.subjectId === subjectId)) throw resErr('NOT_IN_RESULT');
  const open = db.resultRechecks.find((r) => r.publicationId === pub.id && r.studentId === st.id && r.subjectId === subjectId && r.status === 'open');
  if (open) throw resErr('RECHECK_OPEN', { details: { requestId: open.id } });
  const seq = db.resultRechecks.filter((r) => r.schoolId === c.school.id).reduce((n, r) => Math.max(n, r.seq), 0) + 1;
  const assignedTo = assigneeOf(db, pub.divisionId, subjectId, c.today);
  const rec: ResultRecheckRecord = {
    id: id('rck'),
    seq,
    schoolId: c.school.id,
    yearId: pub.yearId,
    publicationId: pub.id,
    version: pub.version,
    examId: e.id,
    studentId: st.id,
    subjectId,
    guardianId: guardian.id,
    reason,
    raisedAt: c.now,
    status: 'open',
    onBehalf: false,
    ...(assignedTo ? { assignedTo } : {}),
  };
  db.resultRechecks.push(rec);
  const text = RESULTS_TEXTS.recheckRaised(fullName(st), subjectNameOf(db, subjectId), e.name);
  if (assignedTo) tellPerson(db, assignedTo, text);
  else for (const p of examCellPersons(db, c.school, e.groupId, c.today)) tellPerson(db, p.id, text);
  logEvent('result_recheck_raised', `${recheckNo(seq)} ${e.name} ${subjectNameOf(db, subjectId)}`, undefined);
  const answer: ResultRecheckResultDto = { request: familyRequestOf(db, rec), duplicate: false, message: RESULTS_TEXTS.recheckSent };
  rememberAnswer(db, c.school.id, key, answer, c.now);
  return answer;
}

function familyRequestOf(db: MockDb, r: ResultRecheckRecord): ResultRecheckResultDto['request'] {
  const g = db.guardians.find((v) => v.id === r.guardianId);
  return {
    id: r.id,
    subjectId: r.subjectId,
    subjectName: subjectNameOf(db, r.subjectId),
    reason: r.reason,
    raisedAt: r.raisedAt,
    raisedByName: g?.name ?? '',
    status: r.status,
    reply: r.status === 'answered' ? (r.reply ?? null) : null,
    answeredByName: r.status === 'answered' ? nameOfPerson(db, r.answeredBy) : null,
    answeredAt: r.status === 'answered' ? (r.answeredAt ?? null) : null,
  };
}

/* ---------- who may see and answer ---------- */

const cellOf = (x: MarksX, e: ExamRecord): boolean => x.acc.cell && cellCovers(x.acc, e.groupId);

/** A teacher of the subject in the division (owner of a sheet today) or the person the request was assigned to. */
function teachesIt(x: MarksX, e: ExamRecord, r: ResultRecheckRecord, pub: ResultPublicationRecord): boolean {
  if (r.assignedTo === x.person.id) return true;
  const staffId = x.acc.staffId;
  if (!staffId) return false;
  return sheetsOfExam(x.db, e.id).some((s) => s.divisionId === pub.divisionId && s.subjectId === r.subjectId && ownerOf(x.db, s, x.today).staffId === staffId);
}

export function recheckRowDto(x: MarksX, r: ResultRecheckRecord, cache: ResCache): RecheckRowDto | null {
  const { db } = x;
  const pub = pubById(db, x.school.id, r.publicationId);
  const e = db.exams.find((v) => v.id === r.examId);
  const st = db.students.find((s) => s.id === r.studentId);
  if (!pub || !e || !st) return null;
  const mine = divisionResults(db, e, pub.divisionId, x.today, cache).byId.get(st.id);
  const fig = mine?.figures.subjects.find((s) => s.subjectId === r.subjectId);
  let paperText = '';
  if (fig) {
    if (fig.code) paperText = RESULT_CODE_TEXT[fig.code];
    else if (fig.total !== null) {
      const grace = mine?.papers.get(r.subjectId)?.grace ?? 0;
      paperText = `${markText(fig.total - grace)} of ${markText(fig.max)}${grace > 0 ? `, grace +${markText(grace)}, shown ${markText(fig.total)}` : ''}`;
    }
  }
  const sheets = sheetsOfExam(db, e.id)
    .filter((s) => s.divisionId === pub.divisionId && s.subjectId === r.subjectId)
    .map((s) => ({ sheetId: s.id, partLabel: s.part === 'whole' ? 'Marks' : MARK_SHEET_PART_LABELS[s.part] }));
  const req: ApprovalRequestRecord | undefined = r.changeRequestId ? db.approvalRequests.find((v) => v.id === r.changeRequestId) : undefined;
  const open = req ? req.status === 'Pending' || req.status === 'Info requested' : false;
  const change = req ? { requestId: req.id, no: requestNo(req.seq), status: req.status, stateLabel: open ? (req.approverRole === 'trustee' ? 'Needs Trustee' : 'Needs Principal') : '' } : null;
  const cell = cellOf(x, e);
  const mineToAnswer = teachesIt(x, e, r, pub);
  const canReply = r.status === 'open' && (cell || mineToAnswer);
  let canReason: string | null = null;
  if (r.status === 'answered') canReason = 'Already answered.';
  else if (!cell && !mineToAnswer) canReason = 'Only the teacher of this subject answers.';
  const g = db.guardians.find((v) => v.id === r.guardianId);
  return {
    id: r.id,
    no: recheckNo(r.seq),
    examId: e.id,
    examName: e.name,
    classLabel: classLabelById(db, pub.classId),
    divisionId: pub.divisionId,
    divisionLabel: divisionLabel(db, pub.divisionId),
    studentId: st.id,
    studentName: fullName(st),
    roll: mine?.roll ?? null,
    subjectId: r.subjectId,
    subjectName: subjectNameOf(db, r.subjectId),
    raisedByName: g?.name ?? '',
    raisedAt: r.raisedAt,
    reason: r.reason,
    status: r.status,
    overdue: isOverdue(db, r, x.today),
    dueOn: dueOnOf(db, r.schoolId, r.yearId, r.raisedAt),
    assignedTo: person(db, r.assignedTo),
    reply: r.reply ?? null,
    answeredBy: person(db, r.answeredBy),
    answeredAt: r.answeredAt ?? null,
    onBehalf: r.onBehalf,
    paperText,
    sheets,
    change,
    can: { reply: canReply, reassign: cell && r.status === 'open', requestChange: (cell || mineToAnswer) && sheets.length > 0 && !open },
    canReason: canReply ? null : canReason,
  };
}

/** Re-checks a caller may see: a teacher the own division-subjects, the exam cell and the Principal the school (inside the scope of the cell). */
export function visibleRechecks(x: MarksX, examId: string | null, cache: ResCache): ResultRecheckRecord[] {
  const { db } = x;
  const out: ResultRecheckRecord[] = [];
  for (const r of db.resultRechecks) {
    if (r.schoolId !== x.school.id || (examId && r.examId !== examId)) continue;
    const e = db.exams.find((v) => v.id === r.examId);
    const pub = pubById(db, x.school.id, r.publicationId);
    if (!e || !pub) continue;
    if (cellOf(x, e) || (x.acc.kind === 'teacher' && teachesIt(x, e, r, pub))) out.push(r);
  }
  void cache;
  return out;
}

export function rechecksDto(x: MarksX, q: { examId?: string | undefined; status?: string | undefined; page?: number | undefined }): RechecksDto {
  const { db } = x;
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw resDenied();
  if (!x.acc.cell && x.acc.kind !== 'teacher') throw resDenied();
  const cache = newCache();
  const settings = resultSettingsOf(db, x.school.id);
  const all = visibleRechecks(x, null, cache);
  const exams = [...new Set(all.map((r) => r.examId))].map((eid) => db.exams.find((e) => e.id === eid)).filter((e): e is ExamRecord => !!e);
  const examId = q.examId && exams.some((e) => e.id === q.examId) ? q.examId : null;
  const scoped = all.filter((r) => !examId || r.examId === examId);
  const counts = {
    open: scoped.filter((r) => r.status === 'open').length,
    overdue: scoped.filter((r) => isOverdue(db, r, x.today)).length,
    answered: scoped.filter((r) => r.status === 'answered').length,
    all: scoped.length,
  };
  const filter: RecheckFilter = q.status === 'overdue' || q.status === 'answered' || q.status === 'all' || q.status === 'open' ? q.status : 'open';
  const picked = scoped
    .filter((r) => (filter === 'all' ? true : filter === 'overdue' ? isOverdue(db, r, x.today) : r.status === filter))
    .sort((a, b) => b.raisedAt - a.raisedAt);
  const page = Math.max(1, Math.floor(q.page ?? 1));
  const slice = picked.slice((page - 1) * RECHECK_PAGE, page * RECHECK_PAGE);
  const items = slice.map((r) => recheckRowDto(x, r, cache)).filter((v): v is RecheckRowDto => v !== null);
  const choices = new Map<string, ResultsPersonDto>();
  if (x.acc.cell) {
    for (const a of db.subjectAllocations) {
      const st = db.staff.find((s) => s.id === a.staffId && s.schoolId === x.school.id && s.status !== 'left');
      if (st && !choices.has(st.personId) && a.from <= x.today && (!a.to || a.to >= x.today)) choices.set(st.personId, { id: st.personId, name: nameOfPerson(db, st.personId) });
    }
  }
  return {
    exams: exams.map((e) => examChoiceDto(x.db, e, x.today)),
    examId,
    filter,
    counts,
    items,
    total: picked.length,
    page,
    pageSize: RECHECK_PAGE,
    replyDays: settings.recheckReplyDays,
    recheckOff: settings.recheckWindowDays === 0,
    teacherChoices: [...choices.values()].sort((a, b) => a.name.localeCompare(b.name)),
    can: { reassign: x.acc.cell, export: true },
    readOnlyReason: x.lock ? x.lock.message : null,
  };
}

function findOwn(x: MarksX, rid: string | undefined): { r: ResultRecheckRecord; e: ExamRecord; pub: ResultPublicationRecord } {
  const r = x.db.resultRechecks.find((v) => v.id === rid && v.schoolId === x.school.id);
  const e = r ? x.db.exams.find((v) => v.id === r.examId) : undefined;
  const pub = r ? pubById(x.db, x.school.id, r.publicationId) : undefined;
  if (!r || !e || !pub) throw resErr('NOT_FOUND');
  if (!cellOf(x, e) && !(x.acc.kind === 'teacher' && teachesIt(x, e, r, pub))) throw resErr('NOT_FOUND');
  return { r, e, pub };
}

export function replyRecheck(x: MarksX, rid: string | undefined, input: Partial<RecheckReplyInputDto>): RecheckReplyResultDto {
  const { db } = x;
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw resDenied();
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const { r, e, pub } = findOwn(x, rid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rc_reply', r.id, requestId);
  const prior = priorAnswer<RecheckReplyResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  const cell = cellOf(x, e);
  const mine = teachesIt(x, e, r, pub);
  if (!cell && !mine) throw resErr('NOT_ALLOTTED');
  if (r.status === 'answered') throw resErr('ALREADY_ANSWERED');
  const reply = typeof input.reply === 'string' ? input.reply.trim() : '';
  if (reply.length < RECHECK_REPLY_MIN || reply.length > RECHECK_REPLY_MAX) throw resErr('REPLY_REQUIRED', { fields: { reply: 'Write the reply (1 to 500 characters).' } });
  r.status = 'answered';
  r.reply = reply;
  r.answeredBy = x.person.id;
  r.answeredAt = x.now;
  r.onBehalf = !mine;
  const st = db.students.find((s) => s.id === r.studentId);
  if (st) notifyStudents(db, x.school, e, pub, 'recheck_answered', [st], x.now, { guardianId: r.guardianId, subjectName: subjectNameOf(db, r.subjectId) });
  logEvent('result_recheck_answered', `${recheckNo(r.seq)} ${e.name}${r.onBehalf ? ' on behalf' : ''}`, x.person.id);
  const row = recheckRowDto(x, r, newCache());
  const answer: RecheckReplyResultDto = { row: row as RecheckRowDto, duplicate: false, message: RESULTS_TEXTS.recheckReplySaved };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

export function reassignRecheck(x: MarksX, rid: string | undefined, input: Partial<RecheckReassignInputDto>): RecheckReassignResultDto {
  const { db } = x;
  if (!x.acc.cell) throw resDenied();
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const { r, e } = findOwn(x, rid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rc_reassign', r.id, requestId);
  const prior = priorAnswer<RecheckReassignResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (r.status === 'answered') throw resErr('ALREADY_ANSWERED');
  const teacherId = typeof input.teacherId === 'string' ? input.teacherId : '';
  const st = teacherId ? staffOfPerson(db, x.school.id, teacherId) : undefined;
  const teaches = !!st && st.status !== 'left' && db.subjectAllocations.some((a) => a.staffId === st.id && a.subjectId === r.subjectId && a.from <= x.today && (!a.to || a.to >= x.today));
  if (!st || !teaches) throw resErr('NOT_ALLOTTED', { message: 'This teacher is not allotted to the subject.' });
  r.assignedTo = st.personId;
  const stu = db.students.find((s) => s.id === r.studentId);
  tellPerson(db, st.personId, RESULTS_TEXTS.recheckRaised(stu ? fullName(stu) : '', subjectNameOf(db, r.subjectId), e.name));
  logEvent('result_recheck_reassigned', `${recheckNo(r.seq)} to ${nameOfPerson(db, st.personId)}`, x.person.id);
  const answer: RecheckReassignResultDto = { row: recheckRowDto(x, r, newCache()) as RecheckRowDto, duplicate: false, message: RESULTS_TEXTS.recheckReassigned(nameOfPerson(db, st.personId)) };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

/* ---------- the clock: the overdue alert (RS15, RS30) ---------- */

/** Open re-checks of the school past the reply time, today. */
export const overdueOf = (db: MockDb, schoolId: string, today: string): ResultRecheckRecord[] => db.resultRechecks.filter((r) => r.schoolId === schoolId && isOverdue(db, r, today));

/** The first read of the day tells the exam cell and the Principal how many are overdue; returns the people told. */
export function sendOverdueAlert(db: MockDb, school: { id: string; orgId: string }, today: string): number {
  const rec = db.resultJobs.find((j) => j.schoolId === school.id);
  if (rec?.overdueAlertOn === today) return 0;
  const late = overdueOf(db, school.id, today);
  if (late.length === 0) return 0;
  const days = resultSettingsOf(db, school.id).recheckReplyDays;
  const text = RESULTS_TEXTS.recheckOverdue(late.length, days);
  const schoolRec = db.schools.find((s) => s.id === school.id);
  if (!schoolRec) return 0;
  const told = new Set<string>(examCellPersons(db, schoolRec, null, today).map((p) => p.id));
  for (const pid of principalsOf(db, school.id, today)) told.add(pid);
  for (const pid of told) tellPerson(db, pid, text);
  for (const r of late) r.alertedOn = today;
  if (rec) rec.overdueAlertOn = today;
  else db.resultJobs.push({ schoolId: school.id, lastJobsAt: 0, overdueAlertOn: today });
  logEvent('result_recheck_overdue', `${late.length} ${plural(late.length, 'request', 'requests')} overdue`);
  return told.size;
}
