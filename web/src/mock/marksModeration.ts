import type {
  MarksGraceHistoryDto,
  MarksGraceInputDto,
  MarksGraceRemoveInputDto,
  MarksGraceRemoveResultDto,
  MarksGraceResultDto,
  MarksModerationClassDto,
  MarksModerationDto,
  MarksModerationExamDto,
  MarksModerationLineDto,
  MarksModerationState,
} from '@/api/dto/marks';
import { EXAM_TYPE_LABELS } from '@/domain/exams';
import { MARKS_ERRORS, MARKS_GRACE_HISTORY_SHOWN, MARKS_TEXTS, graceNeed, graceProblem } from '@/domain/marks';
import { id } from '@/lib/ids';
import type { ExamRecord, MarkGraceRecord } from './db';
import { forbidden, notFound } from './http';
import {
  addHistory,
  classLabelById,
  classLockOf,
  divisionLabel,
  err,
  marksClassIds,
  marksSettingsOf,
  nameOfPerson,
  priorAnswer,
  rememberAnswer,
  requestKey,
  rosterIndex,
  studentName,
  subjectNameOf,
  validRequestId,
  yearIsEditable,
  type MarksX,
} from './marksCore';
import { cellCovers } from './marksAccess';
import { paperGroups, studentPapers, type StudentPaper } from './marksGrace';
import { classPublished } from './marksLocks';
import { pendingChangesOf, payloadOf } from './marksChange';
import { defaultYear } from './calendarCore';
import { logEvent } from './services';

/**
 * Moderation (grace) of Flow 15b-2, M28 to M30. A paper total 1 up to the grace limit marks under the pass mark is listed; grace is stored apart from the entered
 * cells, on the paper total, with who and when, and obeys the limit of subjects per student. Only a locked class, before its result is published.
 */

/** The Principal, and the staff the Principal named when the setting says so. */
export function mayGiveGrace(x: MarksX): boolean {
  if (x.acc.kind === 'principal') return true;
  const s = marksSettingsOf(x.db, x.school.id);
  return s.graceGivenBy === 'principal_and_named' && !!x.acc.staffId && s.graceStaffIds.includes(x.acc.staffId);
}

/** Who may open the panel: the people who give grace and the exam cell (read only). */
export const seesModeration = (x: MarksX): boolean => mayGiveGrace(x) || x.acc.cell;

const exLabel = (x: MarksX, e: ExamRecord): string[] => {
  const labels = [...e.classIds].map((c) => classLabelById(x.db, c));
  return labels.length <= 2 ? labels : [labels[0] as string, labels[labels.length - 1] as string];
};

export const moderationExamDto = (x: MarksX, e: ExamRecord): MarksModerationExamDto => ({
  id: e.id,
  name: e.name,
  termName: x.db.academicYears.find((y) => y.id === e.yearId)?.terms.find((t) => t.id === e.termId)?.name ?? '',
  type: e.type,
  typeLabel: EXAM_TYPE_LABELS[e.type],
  classText: exLabel(x, e).join(', '),
});

/** Exams with at least one locked class that the caller may open in the panel. */
export function moderationExams(x: MarksX): ExamRecord[] {
  if (!seesModeration(x)) return [];
  const y = defaultYear(x.db, x.school.id);
  return x.db.exams
    .filter((e) => e.schoolId === x.school.id && e.yearId === y?.id && e.stage !== undefined && marksClassIds(x.db, e).some((c) => !!classLockOf(x.db, e.id, c) || e.stage === 'locked' || e.stage === 'published'))
    .filter((e) => x.acc.all || cellCovers(x.acc, e.groupId) || mayGiveGrace(x))
    .sort((a, b) => (b.from ?? '').localeCompare(a.from ?? '') || a.name.localeCompare(b.name));
}

/* ---------- the lines of a class ---------- */

interface Built {
  line: MarksModerationLineDto;
  sp: StudentPaper;
}

function linesOfClass(x: MarksX, e: ExamRecord, classId: string): Built[] {
  const { db } = x;
  const settings = marksSettingsOf(db, x.school.id);
  const idx = rosterIndex(db, e.yearId);
  const published = classPublished(db, e, classId);
  const pending = new Set(pendingChangesOf(db, e.id, classId).map((r) => payloadOf(r)).filter((p) => !!p).map((p) => `${p?.studentId}:${p?.subjectId}`));
  const out: Built[] = [];
  for (const d of db.divisions.filter((v) => v.classId === classId && v.yearId === e.yearId)) {
    const groups = paperGroups(db, e, d.id);
    const bySt = studentPapers(db, e, d.id, idx, x.today, groups);
    for (const [studentId, list] of bySt) {
      for (const sp of list) {
        if (sp.row.kind === 'leaver' || sp.passMark === null || sp.total.marks === null || sp.total.leftOut || !sp.allSubmitted) continue;
        const total = sp.total.marks;
        const need = graceNeed(total, sp.passMark, settings.graceLimit);
        const grace = sp.grace;
        if (!need.listed && !grace) continue;
        const subjectId = sp.group.paper.subjectId;
        const noLonger = !!grace && total >= sp.passMark;
        const giveMax = need.giveMax;
        const key = `${studentId}:${sp.group.paper.id}`;
        let giveReason: string | null = null;
        if (grace) giveReason = null;
        else if (published) giveReason = MARKS_TEXTS.graceBlockedPublished;
        else if (!mayGiveGrace(x)) giveReason = MARKS_TEXTS.graceOnlyPrincipal;
        out.push({
          sp,
          line: {
            key,
            studentId,
            studentName: studentName(sp.row.student),
            roll: sp.row.roll,
            divisionId: d.id,
            divisionLabel: divisionLabel(db, d.id),
            subjectId,
            subjectName: subjectNameOf(db, subjectId),
            paperId: sp.group.paper.id,
            total,
            max: sp.group.paperMax,
            passMark: sp.passMark,
            need: Math.max(0, need.need),
            needText: MARKS_TEXTS.graceNeeds(Math.max(0, need.need)),
            giveMax,
            grace: grace?.grace ?? 0,
            graceId: grace?.id ?? null,
            newTotal: grace ? total + grace.grace : null,
            canGive: !grace && giveReason === null && giveMax > 0,
            giveReason,
            canRemove: !!grace && !published && mayGiveGrace(x),
            removeReason: !grace ? null : published ? MARKS_TEXTS.graceBlockedPublished : !mayGiveGrace(x) ? MARKS_TEXTS.graceOnlyPrincipal : null,
            noLongerNeeded: noLonger,
            changePending: pending.has(`${studentId}:${subjectId}`),
          },
        });
      }
    }
  }
  return out.sort((a, b) => a.line.divisionLabel.localeCompare(b.line.divisionLabel) || (a.line.roll ?? 1e9) - (b.line.roll ?? 1e9) || a.line.subjectName.localeCompare(b.line.subjectName));
}

const stateOf = (x: MarksX, e: ExamRecord, classId: string | null): { state: MarksModerationState; text: string | null } => {
  const s = marksSettingsOf(x.db, x.school.id);
  if (s.graceLimit === 0) return { state: 'switched_off', text: MARKS_TEXTS.graceNoneAtAll };
  if (!s.graceExamTypes.includes(e.type)) return { state: 'type_not_used', text: MARKS_TEXTS.graceNotUsed(EXAM_TYPE_LABELS[e.type]) };
  if (classId && !classLockOf(x.db, e.id, classId) && e.stage !== 'locked' && e.stage !== 'published') return { state: 'not_locked', text: MARKS_TEXTS.graceNotLocked };
  if (classId && classPublished(x.db, e, classId)) return { state: 'published', text: MARKS_TEXTS.graceBlockedPublished };
  return { state: 'ok', text: null };
};

const historyOf = (x: MarksX, e: ExamRecord, classId: string): MarksGraceHistoryDto[] =>
  x.db.markGrace
    .filter((g) => g.examId === e.id && g.classId === classId)
    .sort((a, b) => b.givenAt - a.givenAt)
    .slice(0, MARKS_GRACE_HISTORY_SHOWN)
    .map((g) => {
      const st = x.db.students.find((v) => v.id === g.studentId);
      return {
        id: g.id,
        at: g.givenAt,
        byName: nameOfPerson(x.db, g.givenBy),
        studentName: st ? studentName(st) : '',
        divisionLabel: divisionLabel(x.db, g.divisionId),
        subjectName: subjectNameOf(x.db, g.subjectId),
        originalTotal: g.originalMarks,
        grace: g.grace,
        newTotal: g.newMarks,
        reason: g.reason ?? null,
        active: g.removedAt === undefined,
        removedAt: g.removedAt ?? null,
        removedByName: g.removedBy ? nameOfPerson(x.db, g.removedBy) : null,
        limitAtTime: g.limitAtTime,
        passMarkAtTime: g.passMarkAtTime,
      };
    });

export function moderationDto(x: MarksX, q: { examId?: string; classId?: string }): MarksModerationDto {
  if (!seesModeration(x)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  const { db } = x;
  const y = defaultYear(db, x.school.id);
  const exams = moderationExams(x);
  const e = (q.examId ? exams.find((v) => v.id === q.examId) : undefined) ?? (q.examId ? undefined : exams[0]);
  if (q.examId && !e) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
  const settings = marksSettingsOf(db, x.school.id);
  const empty: MarksModerationDto = {
    yearLabel: y?.name ?? '',
    exams: exams.map((v) => moderationExamDto(x, v)),
    exam: null,
    classes: [],
    classId: null,
    classLabel: null,
    state: 'ok',
    stateText: null,
    limitText: MARKS_TEXTS.graceLimitLine(settings.graceLimit, settings.graceSubjectsMax),
    settings: { graceLimit: settings.graceLimit, graceSubjectsMax: settings.graceSubjectsMax, graceExamTypes: settings.graceExamTypes, graceShownToParents: settings.graceShownToParents },
    lines: [],
    history: [],
    counts: { listed: 0, given: 0, waiting: 0, students: 0 },
    pendingChanges: 0,
    can: { give: false, giveReason: MARKS_TEXTS.graceNotLocked, giveAll: false, export: false },
    readOnlyReason: mayGiveGrace(x) ? null : MARKS_TEXTS.graceOnlyPrincipal,
  };
  if (!e) return empty;
  const lockedClasses = marksClassIds(db, e).filter((c) => !!classLockOf(db, e.id, c) || e.stage === 'locked' || e.stage === 'published');
  const classes: MarksModerationClassDto[] = marksClassIds(db, e).map((classId) => {
    const locked = lockedClasses.includes(classId);
    const built = locked ? linesOfClass(x, e, classId) : [];
    return { classId, label: classLabelById(db, classId), locked, listed: built.length, waiting: built.filter((b) => !b.sp.grace).length };
  });
  const chosen = (q.classId && classes.find((c) => c.classId === q.classId)) || classes.find((c) => c.locked) || classes[0];
  if (q.classId && !classes.some((c) => c.classId === q.classId)) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
  const classId = chosen?.classId ?? null;
  const st = stateOf(x, e, classId);
  const built = classId && st.state !== 'switched_off' && st.state !== 'type_not_used' && st.state !== 'not_locked' ? linesOfClass(x, e, classId) : [];
  const given = built.filter((b) => !!b.sp.grace).length;
  const waiting = built.length - given;
  const mayGive = mayGiveGrace(x);
  const year = yearIsEditable(db, e);
  let giveReason: string | null = null;
  if (!mayGive) giveReason = MARKS_TEXTS.graceOnlyPrincipal;
  else if (x.lock) giveReason = x.lock.message;
  else if (!year) giveReason = MARKS_TEXTS.closedYear;
  else if (st.state !== 'ok') giveReason = st.text;
  else if (built.length === 0) giveReason = MARKS_TEXTS.graceNone(settings.graceLimit);
  else if (waiting === 0) giveReason = MARKS_TEXTS.graceNothing;
  return {
    ...empty,
    exam: moderationExamDto(x, e),
    classes,
    classId,
    classLabel: classId ? classLabelById(db, classId) : null,
    state: st.state,
    stateText: built.length === 0 && st.state === 'ok' ? MARKS_TEXTS.graceNone(settings.graceLimit) : st.text,
    lines: built.map((b) => b.line),
    history: classId ? historyOf(x, e, classId) : [],
    counts: { listed: built.length, given, waiting, students: new Set(built.map((b) => b.line.studentId)).size },
    pendingChanges: classId ? pendingChangesOf(db, e.id, classId).length : 0,
    can: { give: giveReason === null && waiting > 0, giveReason, giveAll: giveReason === null && waiting > 0, export: true },
    readOnlyReason: !mayGive ? MARKS_TEXTS.graceOnlyPrincipal : x.lock ? x.lock.message : !year ? MARKS_TEXTS.closedYear : null,
  };
}

/* ---------- give ---------- */

type GraceAnswer = MarksGraceResultDto;

function needGraceRights(x: MarksX, e: ExamRecord): void {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  if (!mayGiveGrace(x)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.graceOnlyPrincipal);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  if (!yearIsEditable(x.db, e)) throw err('YEAR_CLOSED', { message: MARKS_TEXTS.closedYear });
}

export function giveGrace(x: MarksX, e: ExamRecord, input: MarksGraceInputDto): MarksGraceResultDto {
  const { db } = x;
  needGraceRights(x, e);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('grace', e.id, requestId);
  const prior = priorAnswer<GraceAnswer>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const body = input as Partial<MarksGraceInputDto>;
  const classId = typeof body.classId === 'string' ? body.classId : '';
  if (!marksClassIds(db, e).includes(classId)) throw err('VALIDATION_ERROR', { fields: { classId: 'Choose a class of this exam.' } });
  const settings = marksSettingsOf(db, x.school.id);
  if (settings.graceLimit === 0 || !settings.graceExamTypes.includes(e.type)) throw err('GRACE_NOT_USED', { message: settings.graceLimit === 0 ? MARKS_TEXTS.graceNoneAtAll : MARKS_TEXTS.graceNotUsed(EXAM_TYPE_LABELS[e.type]) });
  if (!classLockOf(db, e.id, classId) && e.stage !== 'locked' && e.stage !== 'published') throw err('NOT_LOCKED', { message: MARKS_TEXTS.graceNotLocked });
  if (classPublished(db, e, classId)) throw err('RESULT_PUBLISHED', { message: MARKS_TEXTS.graceBlockedPublished });
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length > 200) throw err('VALIDATION_ERROR', { fields: { reason: 'Use at most 200 characters.' } });
  const lines = linesOfClass(x, e, classId).filter((b) => !b.sp.grace);
  const wanted: { b: Built; marks: number }[] = [];
  if (body.all === true) {
    for (const b of lines) if (b.line.giveMax > 0) wanted.push({ b, marks: b.line.giveMax });
  } else {
    if (!Array.isArray(body.lines) || body.lines.length === 0) throw err('VALIDATION_ERROR', { fields: { lines: 'Choose at least one row.' } });
    const seen = new Set<string>();
    for (const l of body.lines) {
      const b = lines.find((v) => v.line.studentId === l.studentId && v.line.subjectId === l.subjectId);
      if (!b) throw err('VALIDATION_ERROR', { fields: { lines: 'A row is not in the list any more. Refresh the page.' } });
      const k = `${l.studentId}:${l.subjectId}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const problem = graceProblem(l.marks, b.line.giveMax);
      if (problem) throw err('OVER_LIMIT', { message: problem, fields: { marks: problem } });
      wanted.push({ b, marks: l.marks });
    }
  }
  // the limit of subjects for one student (M29): counted over the active grace in the exam, then over what this call gives
  const perStudent = new Map<string, Set<string>>();
  for (const g of db.markGrace) if (g.examId === e.id && g.removedAt === undefined) (perStudent.get(g.studentId) ?? perStudent.set(g.studentId, new Set()).get(g.studentId))?.add(g.subjectId);
  const skipped: MarksGraceResultDto['skipped'] = [];
  let given = 0;
  for (const w of wanted) {
    const l = w.b.line;
    const set = perStudent.get(l.studentId) ?? perStudent.set(l.studentId, new Set()).get(l.studentId);
    if (settings.graceSubjectsMax !== null && set && !set.has(l.subjectId) && set.size >= settings.graceSubjectsMax) {
      if (body.all === true) {
        skipped.push({ studentName: l.studentName, subjectName: l.subjectName, reason: MARKS_TEXTS.graceTooMany(settings.graceSubjectsMax) });
        continue;
      }
      throw err('TOO_MANY_SUBJECTS', { message: MARKS_TEXTS.graceTooMany(settings.graceSubjectsMax), fields: { marks: MARKS_TEXTS.graceTooMany(settings.graceSubjectsMax) } });
    }
    set?.add(l.subjectId);
    const rec: MarkGraceRecord = {
      id: id('mkg'),
      schoolId: x.school.id,
      yearId: e.yearId,
      examId: e.id,
      classId,
      divisionId: l.divisionId,
      studentId: l.studentId,
      subjectId: l.subjectId,
      paperId: l.paperId,
      originalMarks: l.total,
      grace: w.marks,
      newMarks: l.total + w.marks,
      limitAtTime: settings.graceLimit,
      passMarkAtTime: l.passMark,
      givenBy: x.person.id,
      givenAt: x.now,
      ...(reason ? { reason } : {}),
    };
    db.markGrace.push(rec);
    for (const s of w.b.sp.group.sheets) addHistory(x, s, { action: 'grace_given', summary: `Grace of ${w.marks} for ${l.studentName}: ${l.total} to ${l.total + w.marks}`, ...(reason ? { note: reason } : {}) });
    given += 1;
  }
  if (given === 0) throw err('VALIDATION_ERROR', { message: MARKS_TEXTS.graceNothing, fields: { lines: MARKS_TEXTS.graceNothing } });
  logEvent('marks_grace_given', `${e.name} ${classLabelById(db, classId)}: ${given} papers`, x.person.id);
  const answer: GraceAnswer = { given, skipped, duplicate: false, message: MARKS_TEXTS.graceGiven(given) };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

/* ---------- remove ---------- */

export function removeGrace(x: MarksX, e: ExamRecord, graceId: string, input: MarksGraceRemoveInputDto): MarksGraceRemoveResultDto {
  const { db } = x;
  needGraceRights(x, e);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('grace-remove', graceId, requestId);
  const prior = priorAnswer<MarksGraceRemoveResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const g = db.markGrace.find((v) => v.id === graceId && v.examId === e.id);
  if (!g) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
  if (g.removedAt !== undefined) throw err('VALIDATION_ERROR', { message: 'This grace was already removed.' });
  if (classPublished(db, e, g.classId)) throw err('RESULT_PUBLISHED', { message: MARKS_TEXTS.graceBlockedPublished });
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length > 200) throw err('VALIDATION_ERROR', { fields: { reason: 'Use at most 200 characters.' } });
  g.removedAt = x.now;
  g.removedBy = x.person.id;
  if (reason) g.removeReason = reason;
  const group = paperGroups(db, e, g.divisionId).find((v) => v.paper.id === g.paperId);
  const st = db.students.find((v) => v.id === g.studentId);
  for (const s of group?.sheets ?? []) addHistory(x, s, { action: 'grace_removed', summary: `Grace of ${g.grace} removed for ${st ? studentName(st) : ''}`, ...(reason ? { note: reason } : {}) });
  logEvent('marks_grace_removed', `${e.name} ${g.id}`, x.person.id);
  const answer: MarksGraceRemoveResultDto = { duplicate: false, message: MARKS_TEXTS.graceRemoved };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

/** Papers within the limit that have no grace yet, over the locked classes of an exam before its result is published (the Home figure). */
export function moderationWaitingOf(x: MarksX, e: ExamRecord): number {
  let n = 0;
  for (const classId of marksClassIds(x.db, e)) {
    if (classPublished(x.db, e, classId)) continue;
    if (!classLockOf(x.db, e.id, classId) && e.stage !== 'locked') continue;
    n += linesOfClass(x, e, classId).filter((b) => !b.sp.grace).length;
  }
  return n;
}
