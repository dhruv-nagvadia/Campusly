import type { CorrectionInboxDto, CorrectionRequest, DecisionRequest, StudentCorrectionDto, StudentCorrectionsDto } from '@/api/dto/students';
import { CORRECTION_STATUS_LABELS } from '@/domain/students';
import { correctionSchema, decisionSchema, istToday } from '@/lib/validationStudents';
import { id } from '@/lib/ids';
import type { MockDb, SchoolRecord, StudentCorrectionRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { route } from '../server';
import { logEvent, sendMessage } from '../services';
import {
  applyCorrection,
  check,
  classLabelOf,
  correctionValue,
  currentValueOf,
  enrolmentFor,
  fieldLabel,
  findStudent,
  NO_STUDENT_VIEW,
  open,
  primaryGuardian,
  requireView,
  studentTag,
  studentYear,
  trimmed,
} from '../studentRules';
import { requireStudentEdit, studentName, studentReason, type StudentAcc } from '../studentService';
import { fieldError, type Caller } from './schools';
import { schoolLock } from './academicYears';

/**
 * Flow 9 (A): correction requests (name, date of birth, gender) and the approvals inbox.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14A.
 */

const PAGE = 25;
const OWN_REQUEST = 'You raised this request. Another approver must decide.';
const APPROVER_ONLY = 'Only the Principal or an Owner trustee can approve or reject corrections.';

/** Why this person cannot decide this request now, or null. */
function decideReason(c: Caller, s: SchoolRecord, a: StudentAcc, k: StudentCorrectionRecord): string | null {
  const lock = schoolLock(c, s);
  if (lock) return lock.message;
  if (k.status !== 'pending') return null;
  if (!a.approve) return APPROVER_ONLY;
  if (k.raisedByPersonId === c.person.id) return OWN_REQUEST;
  return null;
}

function correctionDto(c: Caller, s: SchoolRecord, a: StudentAcc, k: StudentCorrectionRecord): StudentCorrectionDto {
  const { db } = c;
  const st = db.students.find((x) => x.id === k.studentId);
  const en = st ? enrolmentFor(db, st.id, studentYear(db, s.id)?.id) : undefined;
  const why = decideReason(c, s, a, k);
  return {
    id: k.id,
    studentId: k.studentId,
    studentName: st ? studentName(st) : 'Unknown student',
    admissionNo: st?.admissionNo ?? '',
    classLabel: en ? classLabelOf(db, en.classId) : '',
    field: k.field,
    fieldLabel: fieldLabel(k.field),
    oldValue: k.oldValue,
    newValue: k.newValue,
    oldDisplay: correctionValue(k.field, k.oldValue),
    newDisplay: correctionValue(k.field, k.newValue),
    reason: k.reason,
    documentName: k.documentName,
    status: k.status,
    raisedBy: k.raisedBy,
    raisedAt: k.raisedAt,
    decidedBy: k.decidedBy ?? null,
    decidedAt: k.decidedAt ?? null,
    decisionReason: k.decisionReason ?? null,
    canDecide: k.status === 'pending' && why === null,
    decideReason: k.status === 'pending' ? why : null,
  };
}

/* ---------- one student's requests ---------- */

function listFor(c: Caller, s: SchoolRecord, a: StudentAcc, studentId: string): StudentCorrectionsDto {
  const items = c.db.studentCorrections
    .filter((k) => k.studentId === studentId)
    .sort((x, y) => y.raisedAt - x.raisedAt)
    .map((k) => correctionDto(c, s, a, k));
  return { items, can: { request: a.edit && !schoolLock(c, s) }, reason: studentReason(c, s, a.edit) };
}

route('GET', '/schools/:id/students/:sid/corrections', (ctx) => {
  const { c, s, a } = open(ctx);
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  const st = findStudent(c, s, a, ctx.params.sid);
  return listFor(c, s, a, st.id);
});

route('POST', '/schools/:id/students/:sid/corrections', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(correctionSchema, ctx.body) as CorrectionRequest;
  const newValue = data.newValue.trim();
  if (db.studentCorrections.some((k) => k.studentId === st.id && k.field === data.field && k.status === 'pending')) {
    throw fieldError('field', 'A request for this field is already pending', 'CORRECTION_PENDING');
  }
  const old = currentValueOf(st, data.field);
  if (old === newValue) throw fieldError('newValue', 'Same as the current value', 'NO_CHANGE');
  const k: StudentCorrectionRecord = {
    id: id('crq'),
    schoolId: s.id,
    studentId: st.id,
    field: data.field,
    oldValue: old,
    newValue,
    reason: data.reason.trim(),
    documentName: data.documentName.trim(),
    status: 'pending',
    raisedByPersonId: c.person.id,
    raisedBy: c.person.name,
    raisedAt: c.ctx.now,
  };
  db.studentCorrections.push(k);
  logEvent('student_correction_raised', `To the Principal: Correction request for ${studentTag(st)}: ${fieldLabel(data.field)} from ${correctionValue(data.field, old) || 'empty'} to ${correctionValue(data.field, newValue)}. Please review. Raised by ${c.person.name}`, c.person.id);
  return listFor(c, s, a, st.id);
});

/* ---------- the inbox ---------- */

route('GET', '/schools/:id/student-corrections', (ctx) => {
  const { c, s, a } = open(ctx);
  requireView(a);
  if (!(a.edit || a.approve || c.kind === 'trust')) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  const { db } = c;
  const tab = ctx.query.tab === 'decided' ? 'decided' : 'pending';
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const all = db.studentCorrections.filter((k) => k.schoolId === s.id);
  const pending = all.filter((k) => k.status === 'pending').sort((x, y) => y.raisedAt - x.raisedAt);
  const decided = all.filter((k) => k.status !== 'pending').sort((x, y) => (y.decidedAt ?? 0) - (x.decidedAt ?? 0));
  const list = tab === 'pending' ? pending : decided;
  const dto: CorrectionInboxDto = {
    schoolId: s.id,
    schoolName: s.name,
    items: list.slice((page - 1) * PAGE, page * PAGE).map((k) => correctionDto(c, s, a, k)),
    total: list.length,
    page,
    pageSize: PAGE,
    counts: { pending: pending.length, decided: decided.length },
    can: { decide: a.approve && !schoolLock(c, s) },
    readOnlyReason: schoolLock(c, s)?.message ?? (a.approve ? null : APPROVER_ONLY),
    issuedWarning: null,
  };
  return dto;
});

function notifyParent(db: MockDb, studentId: string, text: string): void {
  const st = db.students.find((x) => x.id === studentId);
  const g = st ? primaryGuardian(db, st.familyId) : undefined;
  if (g) sendMessage('whatsapp', g.mobile, text);
}

route('POST', '/schools/:id/student-corrections/:cid/decision', (ctx) => {
  const { c, s, a } = open(ctx);
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  if (!a.approve) throw forbidden(c.kind === 'trust' ? 'OWNER_ONLY' : 'NOT_ALLOWED', APPROVER_ONLY);
  const { db } = c;
  const k = db.studentCorrections.find((x) => x.id === ctx.params.cid && x.schoolId === s.id);
  if (!k) throw notFound('This request was not found.');
  const data = check(decisionSchema, ctx.body) as { decision: DecisionRequest['decision']; reason?: string | undefined };
  if (k.status !== 'pending') throw badRequest('ALREADY_DECIDED', `This request was already ${CORRECTION_STATUS_LABELS[k.status].toLowerCase()}.`);
  if (k.raisedByPersonId === c.person.id) throw forbidden('SELF_APPROVAL', OWN_REQUEST);
  const st = db.students.find((x) => x.id === k.studentId);
  if (!st) throw notFound('This student was not found.');

  if (data.decision === 'approve') {
    if (k.field === 'dob' && k.newValue > istToday()) throw fieldError('decision', 'The new date of birth is in the future', 'DATE_FUTURE');
    applyCorrection(st, k.field, k.newValue);
    k.status = 'approved';
    k.decidedBy = c.person.name;
    k.decidedByPersonId = c.person.id;
    k.decidedAt = c.ctx.now;
    const note = trimmed(data.reason);
    if (note) k.decisionReason = note;
    logEvent('student_correction_approved', `${studentTag(st)}: ${fieldLabel(k.field)} from ${correctionValue(k.field, k.oldValue) || 'empty'} to ${correctionValue(k.field, k.newValue)}, raised by ${k.raisedBy}, approved by ${c.person.name}`, c.person.id);
    const text = `The ${fieldLabel(k.field).toLowerCase()} of ${studentName(st)} has been corrected to ${correctionValue(k.field, k.newValue)}.`;
    notifyParent(db, st.id, text);
    logEvent('student_correction_notice', `To ${k.raisedBy} (Administrative Officer): ${text}`, c.person.id);
  } else {
    const why = trimmed(data.reason);
    if (!why || why.length < 3) throw fieldError('reason', 'Reason is required');
    k.status = 'rejected';
    k.decidedBy = c.person.name;
    k.decidedByPersonId = c.person.id;
    k.decidedAt = c.ctx.now;
    k.decisionReason = why;
    logEvent('student_correction_rejected', `${studentTag(st)}: ${fieldLabel(k.field)}, ${why}, raised by ${k.raisedBy}, rejected by ${c.person.name}`, c.person.id);
    const text = `The correction request was not approved: ${why}.`;
    notifyParent(db, st.id, text);
    logEvent('student_correction_notice', `To ${k.raisedBy} (Administrative Officer): ${text}`, c.person.id);
  }
  return correctionDto(c, s, a, k);
});
