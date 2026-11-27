import type {
  HomeworkEditInputDto,
  HomeworkEditResultDto,
  HomeworkInputDto,
  HomeworkPostResultDto,
  HomeworkWarningDto,
  ReviewAllResultDto,
  ReviewInputDto,
  ReviewResultDto,
  SubmissionFileDto,
  SubmitHomeworkResultDto,
  WithdrawResultDto,
} from '@/api/dto/diary';
import { addDaysIso } from '@/domain/academic';
import { periodWiseFor } from '@/domain/attendancePeriod';
import {
  CLASSWORK_DAYS_BACK,
  checkDueDate,
  checkHomeworkAttachments,
  checkHomeworkText,
  checkReason,
  checkRemark,
  checkSubmissionFiles,
  checkTaughtOn,
  classNumberOf,
  dailyLimitWarning,
  DEFAULT_DIARY_RULES,
  MSG,
  missedInClass,
  noSchoolNotice,
  onlineOffered,
  type Pair,
} from '@/domain/diary';
import { guardiansOf } from './attendanceNotify';
import { classOf, holidayNames, labelOf, noSchoolReason, rosterOf, registerOf, rulesOf as attendanceRulesOf, type RosterRow } from './attendanceService';
import { currentYearOf, dayOf } from './circularService';
import { guardiansOfFamilies } from './communicationDelivery';
import type { AcademicYearRecord, DiaryRulesRecord, DivisionRecord, HomeworkRecord, HomeworkSubmissionRecord, MockDb, PersonRecord, SchoolRecord, StudentRecord } from './db';
import { canReview, canWithdrawHomework, isTeacher, pairsOf, type DiaryAccess } from './diaryAccess';
import { HttpError, badRequest, forbidden } from './http';
import { logEvent } from './services';
import { publishedCells, weekMatches, weekOfDate } from './substitutionCore';
import { ttDayOf } from './timetableService';

/**
 * Flow 14b-I server rules of homework and classwork (HW1 to HW17): the Diary rules row, the audience of a homework, posting, editing,
 * withdrawing, seen marks, online submission and review. Access is `diaryAccess.ts`; the DTOs are built in `diaryViews.ts`.
 * Notifications of section 7 for homework are all App only: there is no WhatsApp or SMS for homework, so nothing is written to the outbox;
 * the guardians the App push would reach are counted on the homework (`notified`) with the shared guardian list of `communicationDelivery.ts`.
 */

export interface DiaryX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: DiaryAccess;
  now: number;
  today: string;
}

/* ---------- rules ---------- */

export function diaryRulesRecordOf(db: MockDb, schoolId: string): DiaryRulesRecord {
  let rec = db.diaryRules.find((r) => r.schoolId === schoolId);
  if (!rec) {
    rec = { schoolId, rules: { ...DEFAULT_DIARY_RULES, approvalCategories: [...DEFAULT_DIARY_RULES.approvalCategories], allowedTypes: [...DEFAULT_DIARY_RULES.allowedTypes] }, saved: false, updatedBy: null, updatedAt: null };
    db.diaryRules.push(rec);
  }
  return rec;
}
export const diaryRulesOf = (db: MockDb, schoolId: string) => diaryRulesRecordOf(db, schoolId).rules;

/* ---------- lookups ---------- */

export const homeworkOf = (db: MockDb, schoolId: string, id: string | undefined): HomeworkRecord | undefined => db.homework.find((h) => h.id === id && h.schoolId === schoolId);
export const postedDayOf = (hw: HomeworkRecord): string => dayOf(hw.postedAt);
export const divisionOf = (db: MockDb, divisionId: string): DivisionRecord | undefined => db.divisions.find((d) => d.id === divisionId);
export const divisionClassNumber = (db: MockDb, d: DivisionRecord): number => {
  const c = classOf(db, d);
  return c ? classNumberOf(c.key) : 0;
};
export const subjectNameOf = (db: MockDb, subjectId: string): string => db.subjects.find((s) => s.id === subjectId)?.name ?? '';
export const nameOfStudent = (st: StudentRecord): string => [st.firstName, st.middleName, st.lastName].filter(Boolean).join(' ');

/** The reason the year of a homework is read only, or null. */
export function yearLock(db: MockDb, yearId: string): string | null {
  const y = db.academicYears.find((v) => v.id === yearId);
  return y && y.status === 'current' ? null : 'This year is closed.';
}
const yearClosed = (): HttpError => new HttpError(409, 'YEAR_CLOSED', 'This year is closed.');

/** Today and the two school days before it: the days classwork can be taught on (Q22). Newest first. */
export function taughtOnChoices(db: MockDb, year: AcademicYearRecord, today: string): string[] {
  const out = [today];
  const hol = holidayNames(db, year.id);
  let d = today;
  for (let i = 0; i < 40 && out.length < CLASSWORK_DAYS_BACK + 1; i++) {
    d = addDaysIso(d, -1);
    if (d < year.start) break;
    if (!noSchoolReason(db, year, d, hol)) out.push(d);
  }
  return out;
}

/* ---------- the audience (HW2) ---------- */

/** Students who take an elective subject of the division (Q19), or null when the subject is for the whole division. */
export function electiveSet(db: MockDb, d: DivisionRecord, subjectId: string): Set<string> | null {
  const g = db.electiveGroups.find((e) => e.yearId === d.yearId && e.classId === d.classId && e.stream === (d.stream ?? '') && e.subjectIds.includes(subjectId));
  if (!g) return null;
  return new Set(db.subjectChoices.filter((c) => c.yearId === d.yearId && c.groupId === g.id && c.subjectIds.includes(subjectId)).map((c) => c.studentId));
}

const livingStatus = (r: RosterRow): boolean => r.enrolment.status === 'active' || r.enrolment.status === 'detained';

/** The first day a child counts in a division on a date: the later of the spell start and the joining date. */
function joinedDivisionOn(r: RosterRow, divisionId: string, date: string): string {
  const sp = r.enrolment.divisions.find((s) => s.divisionId === divisionId && s.from <= date && (!s.to || s.to >= date));
  const from = sp?.from ?? r.enrolment.from;
  return r.student.joinedOn > from ? r.student.joinedOn : from;
}

/** Per request memory of roll lists, so a list of 20 homework reads each division once. */
export class Memo {
  private rolls = new Map<string, RosterRow[]>();
  private sets = new Map<string, Set<string> | null>();
  constructor(readonly db: MockDb) {}
  roll(d: DivisionRecord, date: string): RosterRow[] {
    const k = `${d.id}|${date}`;
    let v = this.rolls.get(k);
    if (!v) {
      v = rosterOf(this.db, d, date).filter(livingStatus);
      this.rolls.set(k, v);
    }
    return v;
  }
  elective(d: DivisionRecord, subjectId: string): Set<string> | null {
    const k = `${d.id}|${subjectId}`;
    if (!this.sets.has(k)) this.sets.set(k, electiveSet(this.db, d, subjectId));
    return this.sets.get(k) ?? null;
  }
}

/** The students who can see a homework on a date: in the division that day, in the elective if there is one, and joined before it was posted or it is still due (HW2). */
export function audienceOf(m: Memo, hw: HomeworkRecord, date: string): RosterRow[] {
  const d = divisionOf(m.db, hw.divisionId);
  if (!d) return [];
  const only = m.elective(d, hw.subjectId);
  const posted = postedDayOf(hw);
  return m.roll(d, date).filter((r) => (!only || only.has(r.student.id)) && (joinedDivisionOn(r, d.id, date) <= posted || (!!hw.dueDate && hw.dueDate >= date)));
}

/** The year-end clamp for reading a homework of a closed year: its roll list is the one of the last school day. */
export const audienceDate = (db: MockDb, hw: HomeworkRecord, today: string): string => {
  const y = db.academicYears.find((v) => v.id === hw.yearId);
  return y && today > y.end ? y.end : today;
};

/** Whether this child can see this homework today (HW2, HW17). */
export function visibleToChild(m: Memo, hw: HomeworkRecord, studentId: string, date: string): boolean {
  return audienceOf(m, hw, date).some((r) => r.student.id === studentId);
}

/* ---------- figures (HW11, 3.9) ---------- */

export interface Figures {
  students: number;
  seen: number;
  submitted: number;
  toReview: number;
  reviewed: number;
  redo: number;
  late: number;
}

export function figuresOf(hw: HomeworkRecord, rows: readonly RosterRow[]): Figures {
  const ids = new Set(rows.map((r) => r.student.id));
  const subs = hw.online ? hw.submissions.filter((s) => ids.has(s.studentId)) : [];
  return {
    students: rows.length,
    seen: hw.seen.filter((s) => ids.has(s[0])).length,
    submitted: subs.length,
    toReview: subs.filter((s) => s.status === 'submitted').length,
    reviewed: subs.filter((s) => s.status === 'reviewed').length,
    redo: subs.filter((s) => s.status === 'redo').length,
    late: subs.filter((s) => s.late).length,
  };
}

export function submissionOf(hw: HomeworkRecord, studentId: string): HomeworkSubmissionRecord | undefined {
  return hw.submissions.find((s) => s.studentId === studentId);
}

/* ---------- Missed in class (HW14) ---------- */

/** Absent or on Leave on the day taught, or in that period for a period-wise division. Worked out when read, never stored, so a correction follows. */
export function missedFor(db: MockDb, hw: HomeworkRecord, studentId: string): boolean {
  if (hw.type !== 'classwork' || !hw.taughtOn) return false;
  const d = divisionOf(db, hw.divisionId);
  const cls = d ? classOf(db, d) : undefined;
  if (!d || !cls) return false;
  const periodWise = periodWiseFor(attendanceRulesOf(db, hw.schoolId), cls.key);
  if (periodWise && hw.slot) {
    const reg = db.attendancePeriodRegisters.find((r) => r.divisionId === hw.divisionId && r.date === hw.taughtOn && r.slot === hw.slot);
    return reg ? missedInClass(reg.entries.find((e) => e.studentId === studentId)?.status) : false;
  }
  const reg = registerOf(db, hw.divisionId, hw.taughtOn);
  return reg ? missedInClass(reg.entries.find((e) => e.studentId === studentId)?.status) : false;
}

/* ---------- notifications (section 7, App only) ---------- */

/** Guardians an App notification of these families would reach. The mock has no push, so this is the count that is kept. */
export const guardiansReached = (db: MockDb, familyIds: readonly string[]): number => guardiansOfFamilies(db, [...new Set(familyIds)]).length;
const familiesOf = (rows: readonly RosterRow[]): string[] => rows.map((r) => r.student.familyId);

/* ---------- warnings (HW5, HW8) ---------- */

export function homeworkWarnings(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, divisionIds: readonly string[], type: 'homework' | 'classwork', dueDate: string | undefined, today: string): HomeworkWarningDto[] {
  const rules = diaryRulesOf(db, school.id);
  const out: HomeworkWarningDto[] = [];
  if (type === 'homework') {
    for (const did of divisionIds) {
      const d = divisionOf(db, did);
      if (!d || d.schoolId !== school.id) continue;
      const n = db.homework.filter((h) => h.divisionId === did && h.type === 'homework' && h.status === 'posted' && postedDayOf(h) === today).length;
      const msg = dailyLimitWarning(n, rules.dailyLimit, labelOf(db, d));
      if (msg) out.push({ code: 'DAILY_LIMIT', message: msg, divisionId: did });
    }
    if (dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) && dueDate >= today && dueDate >= year.start && dueDate <= year.end) {
      const hol = holidayNames(db, year.id);
      const reason = noSchoolReason(db, year, dueDate, hol);
      if (reason) out.push({ code: hol.has(dueDate) ? 'DUE_HOLIDAY' : 'DUE_SUNDAY', message: noSchoolNotice(dueDate, reason), divisionId: null });
    }
  }
  return out;
}

/* ---------- posting (HW1, HW3, HW4, HW6, HW7) ---------- */

const fail = (code: string, message: string, fields: Record<string, string>): HttpError => new HttpError(400, code, message, { fields });

function idsOf(db: MockDb, school: SchoolRecord, year: AcademicYearRecord): { seq: number; code: string } {
  return { seq: db.homework.filter((h) => h.schoolId === school.id && h.yearId === year.id).length + 1, code: school.code.toLowerCase() };
}

function resultOf(db: MockDb, rows: HomeworkRecord[], warnings: HomeworkWarningDto[]): HomeworkPostResultDto {
  const total = rows.reduce((n, h) => n + h.students, 0);
  return {
    items: rows.map((h) => ({ id: h.id, divisionLabel: labelOf(db, divisionOf(db, h.divisionId) as DivisionRecord), students: h.students })),
    message: `Posted to ${total} ${total === 1 ? 'student' : 'students'} and their parents`,
    warnings,
  };
}

export function postHomework(x: DiaryX, input: HomeworkInputDto): HomeworkPostResultDto {
  const { db, school, acc } = x;
  if (acc.kind === 'trust') throw forbidden('READ_ONLY', 'Trustees can read homework but not post it.');
  if (!isTeacher(acc)) throw forbidden('NOT_ALLOWED', 'Only a subject teacher can post homework.');
  const year = currentYearOf(db, school.id);
  if (!year) throw yearClosed();
  const request = (input.clientRequestId ?? '').trim();
  const dup = request ? db.homework.filter((h) => h.schoolId === school.id && h.postedByPersonId === x.person.id && h.clientRequestId === request) : [];
  if (dup.length > 0) return resultOf(db, dup, []);

  const rules = diaryRulesOf(db, school.id);
  const type = input.type;
  if (type !== 'homework' && type !== 'classwork') throw fail('VALIDATION_ERROR', 'Choose Homework or Classwork', { type: 'Choose Homework or Classwork' });
  const targets = [...new Map((input.targets ?? []).map((t) => [`${t.divisionId}|${t.subjectId}`, t])).values()];
  const fields: Record<string, string> = { ...checkHomeworkText(type, String(input.title ?? ''), String(input.instructions ?? '')) };
  if (targets.length === 0) fields.targets = MSG.targets;

  let dueDate: string | null = null;
  let taughtOn: string | null = null;
  let code: string | null = null;
  if (type === 'homework') {
    const due = checkDueDate(input.dueDate, x.today, year.start, year.end);
    if (due) {
      fields.dueDate = due.message;
      code = due.code === 'DUE_PAST' ? 'DUE_PAST' : null;
    } else dueDate = input.dueDate ?? null;
  } else {
    const days = taughtOnChoices(db, year, x.today);
    const day = input.taughtOn ?? x.today;
    const bad = checkTaughtOn(day, days);
    if (bad) fields.taughtOn = bad;
    else taughtOn = day;
  }
  const attachments = (input.attachments ?? []).map((a) => ({ ...a }));
  const fileProblem = checkHomeworkAttachments(attachments, rules);
  if (fileProblem) {
    if (Object.keys(fields).length === 0) throw fail(fileProblem.code, fileProblem.message, { attachments: fileProblem.message });
    fields.attachments = fileProblem.message;
  }
  if (Object.keys(fields).length > 0) throw fail(code ?? 'VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  if (input.onlineSubmission && type === 'classwork') throw fail('ONLINE_NOT_ALLOWED', 'Classwork has no online submission.', { onlineSubmission: 'Classwork has no online submission.' });

  // the pair is checked on the day it is about: the day taught for classwork, today for homework (HW1)
  const pairs = acc.pairs.length > 0 && taughtOn === x.today ? acc.pairs : holdsOn(x, taughtOn ?? x.today);
  const planned: { d: DivisionRecord; pair: Pair; rows: RosterRow[]; classNumber: number }[] = [];
  const memo = new Memo(db);
  for (const t of targets) {
    const d = db.divisions.find((v) => v.id === t.divisionId && v.schoolId === school.id && v.yearId === year.id);
    const pair = pairs.find((p) => p.divisionId === t.divisionId && p.subjectId === t.subjectId);
    if (!d || !pair) throw new HttpError(403, 'NOT_ALLOCATED', 'You are not allocated to this division and subject.', { fields: { targets: 'You are not allocated to this division and subject.' } });
    const only = memo.elective(d, t.subjectId);
    const rows = memo.roll(d, x.today).filter((r) => !only || only.has(r.student.id));
    if (rows.length === 0) throw new HttpError(400, 'NO_STUDENTS', MSG.noStudents, { fields: { targets: MSG.noStudents } });
    const classNumber = divisionClassNumber(db, d);
    if (input.onlineSubmission && !onlineOffered(classNumber, type, rules)) {
      throw fail('ONLINE_NOT_ALLOWED', `Online submission is not offered for ${labelOf(db, d)}.`, { onlineSubmission: `Online submission is not offered for ${labelOf(db, d)}.` });
    }
    planned.push({ d, pair, rows, classNumber });
  }
  if (type === 'classwork' && input.slot) {
    const slot = input.slot;
    const date = taughtOn ?? x.today;
    const day = ttDayOf(date);
    const week = weekOfDate(db, school, date);
    const cells = day ? publishedCells(db, school, date).filter((c) => c.day === day && weekMatches(c.week, week) && c.slot === slot) : [];
    const ok = planned.every((p) => cells.some((c) => c.divisionId === p.d.id && c.subjectId === p.pair.subjectId));
    if (!ok) throw fail('VALIDATION_ERROR', 'Choose a period of this subject', { slot: 'Choose a period of this subject' });
  }

  const warnings = homeworkWarnings(db, school, year, planned.map((p) => p.d.id), type, dueDate ?? undefined, x.today);
  const first = idsOf(db, school, year);
  const batchId = `hwb_${first.code}_${year.start.slice(2, 4)}_${String(first.seq).padStart(5, '0')}`;
  const rows: HomeworkRecord[] = [];
  for (const p of planned) {
    const seq = first.seq + rows.length;
    const hw: HomeworkRecord = {
      id: `hw_${first.code}_${year.start.slice(2, 4)}_${String(seq).padStart(5, '0')}`,
      schoolId: school.id,
      yearId: year.id,
      divisionId: p.d.id,
      subjectId: p.pair.subjectId,
      type,
      title: String(input.title).trim(),
      instructions: String(input.instructions ?? '').trim(),
      dueDate,
      taughtOn,
      slot: type === 'classwork' && input.slot ? input.slot : null,
      online: !!input.onlineSubmission && type === 'homework',
      attachments,
      postedByPersonId: x.person.id,
      postedByStaffId: acc.staffId,
      postedByName: x.person.name,
      postedAt: x.now + rows.length,
      cover: p.pair.cover,
      clientRequestId: request,
      ...(input.clientSubmittedAt ? { clientSubmittedAt: input.clientSubmittedAt } : {}),
      status: 'posted',
      editedAt: null,
      students: p.rows.length,
      batchId,
      notified: guardiansReached(db, familiesOf(p.rows)),
      history: [],
      seen: [],
      submissions: [],
    };
    db.homework.push(hw);
    rows.push(hw);
  }
  logEvent('homework_posted', `${rows.map((h) => h.id).join(', ')} by ${x.person.name}`, x.person.id);
  return resultOf(db, rows, warnings);
}

/** The pairs a teacher holds on another date than today (back-dated classwork): the shared helper of diaryAccess.ts. */
function holdsOn(x: DiaryX, date: string): Pair[] {
  return date === x.today ? x.acc.pairs : pairsOf(x.db, x.school, x.acc.staffId, date);
}

/* ---------- edit and withdraw (HW9, HW10) ---------- */

export function editHomework(x: DiaryX, hw: HomeworkRecord, input: HomeworkEditInputDto): HomeworkEditResultDto & { warnings: HomeworkWarningDto[] } {
  const { db, school, acc } = x;
  if (!isTeacher(acc) || hw.postedByPersonId !== x.person.id) throw forbidden('NOT_ALLOWED', 'Only the teacher who posted it can edit it.');
  if (hw.status === 'withdrawn') throw new HttpError(409, 'NOT_EDITABLE', 'A withdrawn homework cannot be edited.');
  if (yearLock(db, hw.yearId)) throw yearClosed();
  const year = db.academicYears.find((y) => y.id === hw.yearId) as AcademicYearRecord;
  const rules = diaryRulesOf(db, school.id);
  const fields: Record<string, string> = { ...checkHomeworkText(hw.type, String(input.title ?? ''), String(input.instructions ?? '')) };
  let code = 'VALIDATION_ERROR';
  let dueDate = hw.dueDate;
  if (hw.type === 'homework') {
    if (input.dueDate !== hw.dueDate) {
      const due = checkDueDate(input.dueDate, x.today, year.start, year.end);
      if (due) {
        fields.dueDate = due.message;
        if (due.code === 'DUE_PAST') code = 'DUE_PAST';
      } else dueDate = input.dueDate ?? null;
    }
  }
  const attachments = (input.attachments ?? []).map((a) => ({ ...a }));
  const fileProblem = checkHomeworkAttachments(attachments, rules);
  if (fileProblem) {
    fields.attachments = fileProblem.message;
    if (Object.keys(fields).length === 1) code = fileProblem.code;
  }
  let online = hw.online;
  if (typeof input.onlineSubmission === 'boolean' && input.onlineSubmission !== hw.online) {
    if (hw.submissions.length > 0) throw new HttpError(409, 'SUBMISSIONS_EXIST', 'Online submission cannot be changed after a child has submitted.', { fields: { onlineSubmission: 'Online submission cannot be changed after a child has submitted.' } });
    const d = divisionOf(db, hw.divisionId) as DivisionRecord;
    if (input.onlineSubmission && !onlineOffered(divisionClassNumber(db, d), hw.type, rules)) {
      throw fail('ONLINE_NOT_ALLOWED', `Online submission is not offered for ${labelOf(db, d)}.`, { onlineSubmission: `Online submission is not offered for ${labelOf(db, d)}.` });
    }
    online = input.onlineSubmission;
  }
  if (Object.keys(fields).length > 0) throw fail(code, Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);

  hw.history.push({ at: x.now, by: x.person.name, kind: 'edit', before: { title: hw.title, instructions: hw.instructions, dueDate: hw.dueDate, attachments: hw.attachments }, reason: null });
  const dueChanged = hw.type === 'homework' && dueDate !== hw.dueDate;
  hw.title = String(input.title).trim();
  hw.instructions = String(input.instructions ?? '').trim();
  hw.dueDate = dueDate;
  hw.attachments = attachments;
  hw.online = online;
  hw.editedAt = x.now;
  const memo = new Memo(db);
  hw.notified = guardiansReached(db, familiesOf(audienceOf(memo, hw, audienceDate(db, hw, x.today))));
  logEvent('homework_edited', `${hw.id} by ${x.person.name}${dueChanged ? ', due date changed' : ''}`, x.person.id);
  const warnings = dueChanged ? homeworkWarnings(db, school, year, [], 'homework', dueDate ?? undefined, x.today) : [];
  return { id: hw.id, message: dueChanged ? 'Saved. Families are told the due date changed.' : 'Changes saved', dueDateChanged: dueChanged, warnings };
}

export function withdrawHomework(x: DiaryX, hw: HomeworkRecord, reason: string): WithdrawResultDto {
  const { db } = x;
  if (!canWithdrawHomework(x.acc, hw)) throw forbidden('NOT_ALLOWED', 'Only the teacher who posted it, or the Principal, can withdraw it.');
  if (hw.status === 'withdrawn') throw new HttpError(409, 'ALREADY_WITHDRAWN', 'This homework is already withdrawn.');
  if (yearLock(db, hw.yearId)) throw yearClosed();
  const err = checkReason(reason);
  if (err) throw badRequest('VALIDATION_ERROR', err, { reason: err });
  hw.history.push({ at: x.now, by: x.person.name, kind: 'withdraw', before: { title: hw.title, instructions: hw.instructions, dueDate: hw.dueDate, attachments: hw.attachments }, reason: reason.trim() });
  hw.status = 'withdrawn';
  hw.withdrawnReason = reason.trim();
  hw.withdrawnBy = x.person.name;
  hw.withdrawnAt = x.now;
  // only the families that had opened it are told (HW10)
  const seenFamilies = hw.seen.map((s) => db.students.find((st) => st.id === s[0])?.familyId).filter((f): f is string => !!f);
  const notified = guardiansReached(db, seenFamilies);
  logEvent('homework_withdrawn', `${hw.id} by ${x.person.name}: ${reason.trim()}`, x.person.id);
  return { message: 'The homework was withdrawn.', notified };
}

/* ---------- seen (HW11) ---------- */

/** One mark per child, by the guardian who opened the Diary first. Returns true when it was new. */
export function markSeen(hw: HomeworkRecord, studentId: string, guardianId: string, at: number): boolean {
  if (hw.seen.some((s) => s[0] === studentId)) return false;
  hw.seen.push([studentId, guardianId, at]);
  return true;
}

/** The family opened the Diary of this child (3.7). */
export function recordVisit(db: MockDb, studentId: string, guardianId: string, at: number): void {
  const v = db.diaryVisits.find((r) => r.studentId === studentId);
  if (v) {
    v.guardianId = guardianId;
    v.at = at;
  } else db.diaryVisits.push({ studentId, guardianId, at });
}

/* ---------- submission (HW12) and review (HW13) ---------- */

export function guardianOfParent(db: MockDb, st: StudentRecord, mobile: string): { id: string; name: string } | undefined {
  const g = guardiansOf(db, st).find((v) => v.mobile === mobile);
  return g ? { id: g.id, name: g.name } : undefined;
}

export function submitHomework(db: MockDb, hw: HomeworkRecord, st: StudentRecord, by: { id: string; name: string }, files: SubmissionFileDto[], request: string, now: number): SubmitHomeworkResultDto {
  if (hw.type !== 'homework' || !hw.online) throw forbidden('SUBMISSION_NOT_ALLOWED', 'This homework is done in the notebook.');
  if (hw.status === 'withdrawn') throw new HttpError(409, 'HOMEWORK_WITHDRAWN', 'This homework was withdrawn.');
  if (yearLock(db, hw.yearId)) throw yearClosed();
  const row = submissionOf(hw, st.id);
  if (row && request && row.clientRequestId === request) return { message: 'Photo uploaded. The teacher will review it.', status: row.status, late: row.late };
  const problem = checkSubmissionFiles(files);
  if (problem) throw new HttpError(400, problem.code, problem.message, { fields: { files: problem.message } });
  if (row?.status === 'reviewed') throw new HttpError(409, 'ALREADY_REVIEWED', 'The teacher has already reviewed this homework.');
  const late = !!hw.dueDate && dayOf(now) > hw.dueDate;
  const clean = files.map((f) => ({ name: String(f.name), size: Number(f.size), kind: f.kind }));
  if (row) {
    row.history.unshift({ files: row.files, submittedAt: row.submittedAt, late: row.late, status: row.status, remark: row.remark, reviewedAt: row.reviewedAt });
    row.files = clean;
    row.submittedAt = now;
    row.late = late;
    row.status = 'submitted';
    row.remark = null;
    row.reviewedBy = null;
    row.reviewedAt = null;
    row.uploadedBy = 'guardian';
    row.guardianId = by.id;
    row.uploadedByName = by.name;
    if (request) row.clientRequestId = request;
  } else {
    hw.submissions.push({ studentId: st.id, uploadedBy: 'guardian', guardianId: by.id, uploadedByName: by.name, files: clean, submittedAt: now, late, status: 'submitted', remark: null, reviewedBy: null, reviewedAt: null, history: [], ...(request ? { clientRequestId: request } : {}) });
  }
  logEvent('homework_submitted', `${hw.id} ${st.id}${late ? ' (late)' : ''}`);
  return { message: 'Photo uploaded. The teacher will review it.', status: 'submitted', late };
}

function reviewGate(x: DiaryX, hw: HomeworkRecord): void {
  if (!canReview(x.acc, hw)) throw forbidden('NOT_ALLOWED', 'Only the teacher who posted it, or a teacher of this subject in this division, can review.');
  if (hw.status === 'withdrawn') throw new HttpError(409, 'HOMEWORK_WITHDRAWN', 'Withdrawn homework cannot be reviewed.');
  if (yearLock(x.db, hw.yearId)) throw yearClosed();
}

export function reviewSubmission(x: DiaryX, hw: HomeworkRecord, input: ReviewInputDto): ReviewResultDto {
  reviewGate(x, hw);
  if (input.decision !== 'reviewed' && input.decision !== 'redo') throw badRequest('VALIDATION_ERROR', 'Choose Review or Ask to redo', { decision: 'Choose Review or Ask to redo' });
  const remark = String(input.remark ?? '');
  const err = checkRemark(remark, input.decision === 'redo');
  if (err) throw badRequest('VALIDATION_ERROR', err, { remark: err });
  const row = submissionOf(hw, String(input.studentId));
  if (!row) throw new HttpError(404, 'NO_SUBMISSION', 'This child has not submitted yet.');
  if (row.status === 'reviewed') throw new HttpError(409, 'ALREADY_REVIEWED', 'This submission is already reviewed.');
  if (row.status === 'redo') throw new HttpError(409, 'AWAITING_REDO', 'This child was asked to redo it and has not sent it again.');
  row.status = input.decision;
  row.remark = remark.trim() || null;
  row.reviewedBy = x.person.name;
  row.reviewedAt = x.now;
  logEvent('homework_reviewed', `${hw.id} ${row.studentId}: ${input.decision}`, x.person.id);
  return { message: input.decision === 'redo' ? 'Asked to redo' : 'Reviewed', status: row.status };
}

export function reviewAll(x: DiaryX, hw: HomeworkRecord, remarkIn: string | undefined): ReviewAllResultDto {
  reviewGate(x, hw);
  const remark = (remarkIn ?? '').trim() || 'Checked';
  const err = checkRemark(remark, false);
  if (err) throw badRequest('VALIDATION_ERROR', err, { remark: err });
  const rows = hw.submissions.filter((s) => s.status === 'submitted');
  if (rows.length === 0) throw new HttpError(409, 'NOTHING_TO_REVIEW', 'Nothing is waiting for review.');
  for (const r of rows) {
    r.status = 'reviewed';
    r.remark = remark;
    r.reviewedBy = x.person.name;
    r.reviewedAt = x.now;
  }
  logEvent('homework_reviewed_all', `${hw.id}: ${rows.length}`, x.person.id);
  return { message: 'All submissions marked reviewed', reviewed: rows.length };
}

