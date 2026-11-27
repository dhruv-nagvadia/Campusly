import type { MarkSheetChangeDto, MarksChangeInputDto, MarksChangeResultDto } from '@/api/dto/marks';
import { MARKS_ERRORS, MARKS_TEXTS, MARK_CHANGE_REASON_MAX, MARK_CHANGE_REASON_MIN, parseMarkValue, type MarkValue } from '@/domain/marks';
import { requestNo } from '@/domain/approvals';
import { openRequestOf, raiseRequest, registerAction } from './approvalService';
import type { ApprovalRequestRecord, ExamRecord, MarkSheetRecord, MockDb } from './db';
import { HttpError, forbidden } from './http';
import { cellCovers } from './marksAccess';
import {
  addHistory,
  classIsLocked,
  classLabelById,
  dayOf,
  err,
  marksSettingsOf,
  nameOfPerson,
  paperOfSheet,
  priorAnswer,
  rememberAnswer,
  requestKey,
  rosterIndex,
  rosterRows,
  sheetComponents,
  sheetLabel,
  studentName,
  subjectNameOf,
  tellPerson,
  validRequestId,
  yearIsEditable,
  divisionLabel,
  type MarksX,
} from './marksCore';
import { activeGraceOf, paperGroups, paperTotalOf } from './marksGrace';
import { classPublished } from './marksLocks';
import { recordMarkCorrection } from './resultPublish';
import { principalsOf } from './leaveService';
import { logEvent } from './services';

/**
 * Marks change after the lock (Flow 15b-2, M24 to M27). The request is an approvals engine request of action `marks_change`; the Principal decides it in the
 * Approvals inbox (a Principal's own request goes to a Trustee, the engine's rule). Approving writes the cell, keeps the first original value in
 * `sheet.corrections`, writes one history line with both values and tells the person who asked. One Pending request per student, subject and exam.
 */

export interface ChangePayload {
  sheetId: string;
  examId: string;
  classId: string;
  divisionId: string;
  subjectId: string;
  paperId: string;
  studentId: string;
  studentName: string;
  componentId: string;
  componentName: string;
  oldValue: MarkValue;
  newValue: MarkValue;
  reason: string;
}

export const changeKey = (examId: string, studentId: string, subjectId: string): string => `${examId}:${studentId}:${subjectId}`;

/** "31", "AB", "blank". */
export const valueText = (v: MarkValue): string => (v === null ? 'blank' : String(v));

export const payloadOf = (req: ApprovalRequestRecord): ChangePayload | null => (req.action === 'marks_change' && req.payload ? (req.payload as unknown as ChangePayload) : null);

const sheetOfPayload = (db: MockDb, p: ChangePayload): MarkSheetRecord | undefined => db.markSheets.find((s) => s.id === p.sheetId);

/* ---------- request ---------- */

type AskAnswer = MarksChangeResultDto;

export function requestMarksChange(x: MarksX, e: ExamRecord, s: MarkSheetRecord, input: MarksChangeInputDto): MarksChangeResultDto {
  const { db } = x;
  if (x.acc.kind === 'trustee' || x.acc.kind === 'office') throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  const owner = x.acc.staffId !== null && db.staff.find((v) => v.id === x.acc.staffId) && x.acc.staffId;
  const isOwner = !!owner && ownerStaffOf(x, s) === owner;
  const cell = cellCovers(x.acc, e.groupId);
  if (!isOwner && !cell) throw forbidden('NOT_ALLOTTED', MARKS_TEXTS.notAllotted(divisionLabel(db, s.divisionId), subjectNameOf(db, s.subjectId)));
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  if (!yearIsEditable(db, e)) throw err('YEAR_CLOSED', { message: MARKS_TEXTS.closedYear });
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('change', s.id, requestId);
  const prior = priorAnswer<AskAnswer>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!classIsLocked(db, e, s.classId)) throw err('NOT_LOCKED', { message: MARKS_TEXTS.notLockedYet });
  const body = input as Partial<MarksChangeInputDto>;
  const fields: Record<string, string> = {};
  const idx = rosterIndex(db, e.yearId);
  const rows = rosterRows(db, e, s, idx, x.today);
  const row = rows.find((r) => r.student.id === body.studentId);
  if (!row) fields.studentId = 'Choose a student of this sheet.';
  const paper = paperOfSheet(e, s);
  const comp = paper ? sheetComponents(e, paper, s.part).find((c) => c.id === body.componentId) : undefined;
  if (!comp) fields.componentId = 'Choose a part of the paper.';
  const rawValue = typeof body.newValue === 'string' ? body.newValue : typeof body.newValue === 'number' ? String(body.newValue) : '';
  let parsed: MarkValue = null;
  if (comp) {
    if (rawValue.trim() === '') fields.newValue = 'Required';
    else {
      const p = parseMarkValue(rawValue, comp.max, { halfMarks: marksSettingsOf(db, x.school.id).halfMarks, short: comp.short });
      if (!p.ok) fields.newValue = p.message;
      else if (p.value === null) fields.newValue = 'Required';
      else parsed = p.value;
    }
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason === '') fields.reason = 'Required';
  else if (reason.length < MARK_CHANGE_REASON_MIN || reason.length > MARK_CHANGE_REASON_MAX) fields.reason = MARKS_TEXTS.changeReasonNeeded;
  if (Object.keys(fields).length > 0 || !row || !comp) throw err('VALIDATION_ERROR', { fields });
  const old = s.values[row.student.id]?.[comp.id]?.[0] ?? null;
  if (old === parsed) throw err('VALIDATION_ERROR', { message: MARKS_TEXTS.changeSame, fields: { newValue: MARKS_TEXTS.changeSame } });
  const recordId = changeKey(e.id, row.student.id, s.subjectId);
  // Flow 15c-1: a change that comes from a re-check is stored on it (c7)
  const recheck = typeof body.recheckId === 'string' && body.recheckId ? db.resultRechecks.find((r) => r.id === body.recheckId && r.schoolId === x.school.id) : undefined;
  if (typeof body.recheckId === 'string' && body.recheckId && (!recheck || recheck.examId !== e.id || recheck.studentId !== row.student.id || recheck.subjectId !== s.subjectId)) throw new HttpError(404, 'NOT_FOUND', MARKS_ERRORS.NOT_FOUND.message);
  if (openRequestOf(db, 'marks_change', recordId)) throw err('REQUEST_PENDING');
  const name = studentName(row.student);
  const subject = subjectNameOf(db, s.subjectId);
  const payload: ChangePayload = {
    sheetId: s.id,
    examId: e.id,
    classId: s.classId,
    divisionId: s.divisionId,
    subjectId: s.subjectId,
    paperId: s.paperId,
    studentId: row.student.id,
    studentName: name,
    componentId: comp.id,
    componentName: comp.name,
    oldValue: old,
    newValue: parsed,
    reason,
  };
  const req = raiseRequest(
    db,
    {
      orgId: x.school.orgId,
      action: 'marks_change',
      schoolId: x.school.id,
      recordKind: 'marks_change',
      recordId,
      amount: 0,
      title: MARKS_TEXTS.changeTitle(name, subject, e.name, valueText(old), valueText(parsed)),
      detail: MARKS_TEXTS.changeDocText(name, `${sheetLabel(db, s)} ${comp.name}`, e.name, valueText(old), valueText(parsed), reason),
      maker: x.person,
      payload: payload as unknown as Record<string, unknown>,
    },
    x.now,
    x.today,
  );
  if (recheck) recheck.changeRequestId = req.id;
  addHistory(x, s, { action: 'change_requested', summary: `Change asked for ${name}, ${comp.name}: ${valueText(old)} to ${valueText(parsed)}`, note: reason });
  const to: 'Principal' | 'Trustee' = req.approverRole === 'trustee' ? 'Trustee' : 'Principal';
  for (const pid of principalsOf(db, x.school.id, x.today)) {
    if (pid !== x.person.id) tellPerson(db, pid, MARKS_TEXTS.notifyChangeAsked(name, subject, valueText(old), valueText(parsed), reason));
  }
  logEvent('marks_change_asked', `${requestNo(req.seq)} ${e.name}`, x.person.id);
  const answer: AskAnswer = { requestId: req.id, requestNo: requestNo(req.seq), to, message: MARKS_TEXTS.changeSent(to === 'Trustee' ? 'a Trustee' : 'the Principal', requestNo(req.seq)), duplicate: false };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

const ownerStaffOf = (x: MarksX, s: MarkSheetRecord): string | null => {
  const rows = x.db.subjectAllocations.filter((r) => r.divisionId === s.divisionId && r.subjectId === s.subjectId && r.from <= x.today && (!r.to || r.to >= x.today));
  const row = rows.find((r) => r.part === s.part) ?? (s.part !== 'whole' ? rows.find((r) => r.part === 'whole') : undefined);
  return row?.staffId ?? null;
};

/* ---------- apply, closed ---------- */

/** The part of a marks change the Principal's decision needs: the sheet, the exam and the current cell. */
const proxy = (db: MockDb, person: MarksX['person'], now: number): MarksX => ({ db, person, now }) as unknown as MarksX;

/** The seam of 15c (P20): a result of the class is published, so the parent's result must be updated and the report card reissued. */
export function onMarksCorrected(db: MockDb, e: ExamRecord, p: ChangePayload, req: ApprovalRequestRecord, actorName: string, now: number): void {
  if (!classPublished(db, e, p.classId)) return;
  recordMarkCorrection(db, e, { divisionId: p.divisionId, studentId: p.studentId, subjectId: p.subjectId, oldText: valueText(p.oldValue), newText: valueText(p.newValue), reason: p.reason, request: req, byName: actorName, now });
  const school = db.schools.find((v) => v.id === e.schoolId);
  if (!school) return;
  for (const pid of principalsOf(db, school.id, dayOf(Date.now()))) tellPerson(db, pid, MARKS_TEXTS.notifyReissue(divisionLabel(db, p.divisionId)));
}

registerAction('marks_change', {
  apply(db, req, now, actor) {
    const p = payloadOf(req);
    const s = p ? sheetOfPayload(db, p) : undefined;
    const e = p ? db.exams.find((v) => v.id === p.examId) : undefined;
    if (!p || !s || !e) throw new HttpError(409, 'NOT_FOUND', MARKS_ERRORS.NOT_FOUND.message);
    if (!classIsLocked(db, e, s.classId)) throw new HttpError(409, 'NOT_LOCKED', MARKS_TEXTS.changeNotLocked);
    const cur = s.values[p.studentId]?.[p.componentId]?.[0] ?? null;
    if (cur !== p.oldValue) throw new HttpError(409, 'STALE_MARK', MARKS_TEXTS.changeStale);
    const x = proxy(db, actor, now);
    s.revision += 1;
    s.version += 1;
    if (p.newValue === null) {
      const cols = s.values[p.studentId];
      if (cols) {
        delete cols[p.componentId];
        if (Object.keys(cols).length === 0) delete s.values[p.studentId];
      }
    } else (s.values[p.studentId] ??= {})[p.componentId] = [p.newValue, now, s.revision, req.makerId];
    const corrections = (s.corrections ??= {});
    const mine = (corrections[p.studentId] ??= {});
    mine[p.componentId] = mine[p.componentId] ?? { original: p.oldValue, at: now, byName: actor.name, requestId: req.id };
    addHistory(x, s, {
      action: 'change_approved',
      summary: MARKS_TEXTS.changeApplied(p.studentName, valueText(p.oldValue), valueText(p.newValue)),
      note: p.reason,
      cells: [{ studentId: p.studentId, componentId: p.componentId, oldValue: p.oldValue, newValue: p.newValue }],
    });
    // grace stays recorded; a lower total than the one the grace was given on cancels it (the edge in the brief)
    const group = paperGroups(db, e, s.divisionId).find((g) => g.paper.id === s.paperId);
    const grace = activeGraceOf(db, e.id, p.studentId, s.paperId);
    if (group && grace) {
      const total = paperTotalOf(group, p.studentId).marks ?? 0;
      if (total < grace.originalMarks) {
        grace.removedAt = now;
        grace.removedBy = actor.id;
        grace.removeReason = MARKS_TEXTS.graceCancelled;
        for (const sh of group.sheets) addHistory(x, sh, { action: 'grace_removed', summary: `Grace of ${grace.grace} cancelled for ${p.studentName}`, note: MARKS_TEXTS.graceCancelled });
      } else {
        grace.originalMarks = total;
        grace.newMarks = total + grace.grace;
      }
    }
    const last = [...req.history].reverse().find((h) => h.kind === 'Approved');
    tellPerson(db, req.makerId, MARKS_TEXTS.notifyChangeDecided(p.studentName, 'approved', last?.note ?? ''));
    onMarksCorrected(db, e, p, req, actor.name, now);
    logEvent('marks_change_applied', `${requestNo(req.seq)} ${p.studentName}: ${valueText(p.oldValue)} to ${valueText(p.newValue)}`, actor.id);
  },
  closed(db, req, kind, now, actor) {
    const p = payloadOf(req);
    const s = p ? sheetOfPayload(db, p) : undefined;
    if (!p || !s) return;
    const last = [...req.history].reverse().find((h) => h.kind === kind);
    const note = last?.note ?? '';
    addHistory(proxy(db, actor, now), s, {
      action: kind === 'Rejected' ? 'change_rejected' : 'change_withdrawn',
      summary: `Change ${kind === 'Rejected' ? 'rejected' : 'withdrawn'} for ${p.studentName}, ${p.componentName}`,
      ...(note ? { note } : {}),
    });
    if (kind === 'Rejected') tellPerson(db, req.makerId, MARKS_TEXTS.notifyChangeDecided(p.studentName, 'rejected', note));
  },
});

/* ---------- reads ---------- */

const STATUS_LABEL: Record<string, string> = { Pending: 'Pending', 'Info requested': 'Info requested', Approved: 'Approved', Rejected: 'Rejected', Withdrawn: 'Withdrawn' };

export const changeDto = (req: ApprovalRequestRecord): MarkSheetChangeDto | null => {
  const p = payloadOf(req);
  if (!p) return null;
  const decided = [...req.history].reverse().find((h) => h.kind === 'Approved' || h.kind === 'Rejected');
  const open = req.status === 'Pending' || req.status === 'Info requested';
  return {
    requestId: req.id,
    no: requestNo(req.seq),
    studentId: p.studentId,
    studentName: p.studentName,
    componentId: p.componentId,
    componentName: p.componentName,
    oldValue: p.oldValue,
    newValue: p.newValue,
    reason: p.reason,
    askedByName: req.makerName,
    at: req.createdAt,
    status: STATUS_LABEL[req.status] ?? req.status,
    stateLabel: open ? (req.approverRole === 'trustee' ? 'Needs Trustee' : 'Needs Principal') : '',
    decidedByName: decided && !open ? decided.actorName : null,
    decidedAt: decided && !open ? decided.at : null,
    note: decided?.note ?? null,
  };
};

export const changesOfSheet = (db: MockDb, sheetId: string, limit = 20): MarkSheetChangeDto[] =>
  db.approvalRequests
    .filter((r) => r.action === 'marks_change' && (r.payload as unknown as ChangePayload | undefined)?.sheetId === sheetId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit)
    .map((r) => changeDto(r))
    .filter((v): v is MarkSheetChangeDto => v !== null);

/** Marks change requests waiting (Pending or Info requested) for an exam, optionally one class (they block publishing, M27). */
export const pendingChangesOf = (db: MockDb, examId: string, classId?: string): ApprovalRequestRecord[] =>
  db.approvalRequests.filter((r) => {
    if (r.action !== 'marks_change' || (r.status !== 'Pending' && r.status !== 'Info requested')) return false;
    const p = payloadOf(r);
    return !!p && p.examId === examId && (!classId || p.classId === classId);
  });

export const pendingChangesOfSchool = (db: MockDb, schoolId: string): number => db.approvalRequests.filter((r) => r.action === 'marks_change' && r.schoolId === schoolId && (r.status === 'Pending' || r.status === 'Info requested')).length;

export { classLabelById, nameOfPerson };
