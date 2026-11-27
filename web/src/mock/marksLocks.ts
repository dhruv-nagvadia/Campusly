import type {
  MarksExamChoiceDto,
  MarksLockBlockerDto,
  MarksLockClassDto,
  MarksLockInputDto,
  MarksLockPreviewDto,
  MarksLockResultDto,
  MarksUnlockInputDto,
  MarksUnlockResultDto,
} from '@/api/dto/marks';
import {
  MARKS_ERRORS,
  MARKS_TEXTS,
  MARK_UNLOCK_REASON_MAX,
  MARK_UNLOCK_REASON_MIN,
  MARK_SHEET_STATUS_LABELS,
  type MarksClassState,
} from '@/domain/marks';
import { id } from '@/lib/ids';
import type { ExamRecord, MarkLockRecord, MarkSheetRecord } from './db';
import { forbidden } from './http';
import { cellCovers } from './marksAccess';
import {
  addHistory,
  classIsLocked,
  classLabelById,
  classLockOf,
  err,
  flagOf,
  marksClassIds,
  marksSettingsOf,
  nameOfPerson,
  openOf,
  ownerOf,
  plural,
  priorAnswer,
  rememberAnswer,
  requestKey,
  rosterIndex,
  sheetLabel,
  sheetState,
  sheetsOfExam,
  tellPerson,
  validRequestId,
  yearIsEditable,
  classOf,
  type MarksX,
} from './marksCore';
import { principalsOf } from './leaveService';
import { logEvent } from './services';
import { onClassUnlocked } from './resultPublish';
import { coordinatorsCovering } from './syllabusProgressService';

/**
 * Lock and unlock (Flow 15b-2, M18 to M22, D18). The lock is stored per class (`markLocks`); the exam stage becomes `locked` when every class that has a marks
 * paper is locked and goes back to `marks_entry` when one is unlocked. A locked sheet is read only on every surface (`EXAM_LOCKED`); only a change request the
 * Principal approves (marksChange.ts) changes a mark afterwards. Publishing is 15c: `classPublished` is the seam it fills.
 */

/** A result of the class is published: the exam stage says so, or one of the class's divisions is Published (Flow 15c-1, the publication unit is a division). */
export const classPublished = (db: MarksX['db'], e: ExamRecord, classId: string): boolean =>
  e.stage === 'published' || db.resultPublications.some((p) => p.examId === e.id && p.classId === classId && p.status === 'published');

const unique = <T>(list: T[]): T[] => [...new Set(list)];

/* ---------- what blocks a class ---------- */

export function classBlockers(x: MarksX, e: ExamRecord, classId: string): { blockers: MarksLockBlockerDto[]; warnings: string[]; sheets: number; submitted: number } {
  const idx = rosterIndex(x.db, e.yearId);
  const settings = marksSettingsOf(x.db, x.school.id);
  const blockers: MarksLockBlockerDto[] = [];
  const warnings: string[] = [];
  let sheets = 0;
  let submitted = 0;
  for (const s of sheetsOfExam(x.db, e.id).filter((v) => v.classId === classId)) {
    sheets += 1;
    const st = sheetState(x.db, e, s, idx, x.today);
    const label = sheetLabel(x.db, s);
    if (st.students === 0) {
      submitted += 1;
      continue;
    }
    if (st.status === 'submitted' || st.status === 'locked') {
      submitted += 1;
      if (st.entered < st.students) blockers.push({ sheetId: s.id, label, statusLabel: MARK_SHEET_STATUS_LABELS[st.status], reason: MARKS_TEXTS.blockerStudentsWithout(st.students - st.entered) });
      else if (flagOf(st, settings)) warnings.push(MARKS_TEXTS.lockWarningFlag(label));
      continue;
    }
    const noTeacher = !ownerOf(x.db, s, x.today).staffId && !s.behalf;
    const reason = noTeacher ? MARKS_TEXTS.blockerNoTeacher : st.status === 'draft' ? `Draft, ${st.entered} of ${st.students} entered` : 'Not started';
    blockers.push({ sheetId: s.id, label, statusLabel: MARK_SHEET_STATUS_LABELS[st.status], reason });
  }
  return { blockers, warnings, sheets, submitted };
}

function classState(x: MarksX, e: ExamRecord, classId: string): MarksClassState {
  if (!openOf(x.db, e.id, classId)) return 'not_open';
  return classIsLocked(x.db, e, classId) ? 'locked' : 'open';
}

const isPrincipal = (x: MarksX): boolean => x.acc.kind === 'principal';

function unlockBlock(x: MarksX, e: ExamRecord, classId: string): string | null {
  if (!isPrincipal(x)) return MARKS_TEXTS.unlockOnlyPrincipal;
  if (x.lock) return x.lock.message;
  if (!yearIsEditable(x.db, e)) return MARKS_TEXTS.closedYear;
  if (!classLockOf(x.db, e.id, classId)) return MARKS_ERRORS.NOT_LOCKED.message;
  if (classPublished(x.db, e, classId)) return MARKS_ERRORS.RESULT_PUBLISHED.message;
  return null;
}

function lockBlock(x: MarksX, e: ExamRecord): string | null {
  if (x.acc.kind === 'trustee') return MARKS_TEXTS.trusteeRead;
  if (!x.acc.cell) return x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : MARKS_TEXTS.roleCannotOpen;
  if (!cellCovers(x.acc, e.groupId)) return MARKS_ERRORS.OUT_OF_SCOPE.message;
  if (x.lock) return x.lock.message;
  if (!yearIsEditable(x.db, e)) return MARKS_TEXTS.closedYear;
  return null;
}

export function lockClassDtos(x: MarksX, e: ExamRecord): MarksLockClassDto[] {
  return marksClassIds(x.db, e).map((classId) => {
    const state = classState(x, e, classId);
    const b = state === 'open' ? classBlockers(x, e, classId) : { blockers: [], warnings: [], sheets: sheetsOfExam(x.db, e.id).filter((s) => s.classId === classId).length, submitted: 0 };
    const lock = classLockOf(x.db, e.id, classId);
    const unlock = state === 'locked' ? unlockBlock(x, e, classId) : MARKS_ERRORS.NOT_LOCKED.message;
    return {
      classId,
      label: classLabelById(x.db, classId),
      state,
      sheets: b.sheets,
      submitted: state === 'locked' ? b.sheets : b.submitted,
      canLock: state === 'open' && b.blockers.length === 0 && b.sheets > 0,
      blockedReason: state !== 'open' ? null : b.sheets === 0 ? MARKS_TEXTS.noSheets : b.blockers.length > 0 ? MARKS_TEXTS.lockBlocked(b.blockers.length) : null,
      blockers: b.blockers,
      warnings: b.warnings,
      lockedAt: lock?.lockedAt ?? null,
      lockedByName: lock ? nameOfPerson(x.db, lock.lockedBy) : null,
      canUnlock: state === 'locked' && unlock === null,
      unlockReason: state === 'locked' ? unlock : null,
    };
  });
}

/** Used by the progress board: can the caller lock or unlock something now. */
export function lockCan(x: MarksX, e: ExamRecord | undefined): { lock: boolean; lockReason: string | null; unlock: boolean; unlockReason: string | null } {
  if (!e) return { lock: false, lockReason: MARKS_TEXTS.notOpen, unlock: false, unlockReason: MARKS_TEXTS.unlockOnlyPrincipal };
  const block = lockBlock(x, e);
  const classes = lockClassDtos(x, e);
  const anyReady = classes.some((c) => c.canLock);
  const anyOpen = classes.some((c) => c.state === 'open');
  const lock = block === null && anyReady;
  const lockReason = block ?? (lock ? null : anyOpen ? MARKS_TEXTS.lockNothingReady : classes.some((c) => c.state === 'locked') ? MARKS_TEXTS.alreadyLocked : MARKS_TEXTS.notOpen);
  const lockedAny = classes.filter((c) => c.state === 'locked');
  const unlock = lockedAny.some((c) => c.canUnlock);
  const unlockReason = unlock ? null : !isPrincipal(x) ? MARKS_TEXTS.unlockOnlyPrincipal : (lockedAny[0]?.unlockReason ?? MARKS_ERRORS.NOT_LOCKED.message);
  return { lock, lockReason, unlock, unlockReason };
}

export function lockPreviewDto(x: MarksX, e: ExamRecord, exam: MarksExamChoiceDto): MarksLockPreviewDto {
  const settings = marksSettingsOf(x.db, x.school.id);
  return {
    exam,
    classes: lockClassDtos(x, e),
    lockClassByClass: settings.lockClassByClass,
    confirmText: MARKS_TEXTS.lockConfirm,
    can: lockCan(x, e),
  };
}

/* ---------- lock ---------- */

const staffMessage = (x: MarksX, personIds: (string | null | undefined)[], text: string): number => {
  let n = 0;
  for (const p of unique(personIds.filter((v): v is string => !!v))) if (tellPerson(x.db, p, text)) n += 1;
  return n;
};

const recordHistory = (x: MarksX, sheets: MarkSheetRecord[], action: 'locked' | 'unlocked', note: string | null, summary: string): void => {
  for (const s of sheets) addHistory(x, s, { action, summary, note });
};

function setStage(db: MarksX['db'], e: ExamRecord): void {
  if (e.stage === 'published') return;
  const classes = marksClassIds(db, e);
  const all = classes.length > 0 && classes.every((c) => !!classLockOf(db, e.id, c));
  if (all) e.stage = 'locked';
  else if (e.stage === 'locked') e.stage = 'marks_entry';
}

type LockAnswer = MarksLockResultDto;

export function lockMarks(x: MarksX, e: ExamRecord, input: MarksLockInputDto): MarksLockResultDto {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  if (!x.acc.cell) throw forbidden('NOT_ALLOWED', x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : MARKS_TEXTS.roleCannotOpen);
  if (!cellCovers(x.acc, e.groupId)) throw forbidden('OUT_OF_SCOPE', MARKS_ERRORS.OUT_OF_SCOPE.message);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  if (!yearIsEditable(x.db, e)) throw err('YEAR_CLOSED', { message: MARKS_TEXTS.closedYear });
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('lock', e.id, requestId);
  const prior = priorAnswer<LockAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const body = input as Partial<MarksLockInputDto>;
  if (body.confirm !== true) throw err('VALIDATION_ERROR', { message: MARKS_TEXTS.lockConfirmNeeded, fields: { confirm: MARKS_TEXTS.lockConfirmNeeded } });
  const settings = marksSettingsOf(x.db, x.school.id);
  const all = marksClassIds(x.db, e);
  const asked = Array.isArray(body.classIds) ? unique(body.classIds.map(String)) : null;
  if (asked && asked.length === 0) throw err('VALIDATION_ERROR', { fields: { classIds: 'Choose at least one class.' } });
  if (asked && asked.some((c) => !all.includes(c))) throw err('VALIDATION_ERROR', { fields: { classIds: 'Choose classes of this exam.' } });
  const openClasses = all.filter((c) => !!openOf(x.db, e.id, c));
  if (openClasses.length === 0) throw err('NOT_OPEN');
  if (asked && !settings.lockClassByClass && asked.length < all.length) throw err('VALIDATION_ERROR', { message: MARKS_TEXTS.lockClassByClassOff, fields: { classIds: MARKS_TEXTS.lockClassByClassOff } });
  const targets = asked ?? openClasses;
  const dtos = lockClassDtos(x, e);
  const ready = targets.filter((c) => dtos.find((d) => d.classId === c)?.canLock);
  const locked = targets.filter((c) => dtos.find((d) => d.classId === c)?.state === 'locked');
  const notReady = targets
    .filter((c) => !ready.includes(c) && !locked.includes(c) && dtos.find((d) => d.classId === c)?.state === 'open')
    .map((c) => ({ classId: c, label: classLabelById(x.db, c), blockers: dtos.find((d) => d.classId === c)?.blockers ?? [] }));
  const notOpen = targets.filter((c) => dtos.find((d) => d.classId === c)?.state === 'not_open');
  if (asked && notOpen.length > 0) throw err('NOT_OPEN', { message: `${notOpen.map((c) => classLabelById(x.db, c)).join(', ')} ${notOpen.length === 1 ? 'is' : 'are'} not open yet.` });
  const wholeNeedsAll = !settings.lockClassByClass && notReady.length > 0;
  if (ready.length === 0 || wholeNeedsAll) {
    if (ready.length === 0 && notReady.length === 0 && locked.length > 0) throw err('ALREADY_LOCKED', { message: MARKS_TEXTS.alreadyLocked });
    const first = notReady[0];
    throw err('SHEETS_PENDING', {
      message: wholeNeedsAll ? MARKS_TEXTS.lockWholeNeedsAll : first ? `${first.label}: ${MARKS_TEXTS.lockBlocked(first.blockers.length)}` : MARKS_TEXTS.lockNothingReady,
      details: { classes: notReady, sheets: notReady.flatMap((n) => n.blockers) },
    });
  }
  const teachers: (string | null)[] = [];
  const idx = rosterIndex(x.db, e.yearId);
  void idx;
  for (const classId of ready) {
    const rec: MarkLockRecord = { id: id('mkl'), schoolId: x.school.id, yearId: e.yearId, examId: e.id, classId, lockedBy: x.person.id, lockedAt: x.now };
    x.db.markLocks.push(rec);
    const sheets = sheetsOfExam(x.db, e.id).filter((s) => s.classId === classId);
    recordHistory(x, sheets, 'locked', null, `Locked ${classLabelById(x.db, classId)}`);
    for (const s of sheets) teachers.push(ownerOf(x.db, s, x.today).personId);
  }
  setStage(x.db, e);
  const lockedLabels = ready.map((c) => classLabelById(x.db, c));
  const text = MARKS_TEXTS.notifyLocked(e.name);
  const told = staffMessage(x, [...principalsOf(x.db, x.school.id, x.today), ...teachers], text);
  const examLocked = e.stage === 'locked';
  logEvent('marks_locked', `${e.name}: ${lockedLabels.join(', ')}`, x.person.id);
  const answer: LockAnswer = {
    examId: e.id,
    lockedClassIds: ready,
    lockedLabels,
    notReady,
    examLocked,
    teachersTold: told,
    duplicate: false,
    message: notReady.length > 0 ? MARKS_TEXTS.lockedSome(lockedLabels.join(', '), notReady.length) : MARKS_TEXTS.locked(lockedLabels.join(', ')),
  };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  return answer;
}

/* ---------- unlock ---------- */

type UnlockAnswer = MarksUnlockResultDto;

export function unlockMarks(x: MarksX, e: ExamRecord, input: MarksUnlockInputDto): MarksUnlockResultDto {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  if (!isPrincipal(x)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.unlockOnlyPrincipal);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  if (!yearIsEditable(x.db, e)) throw err('YEAR_CLOSED', { message: MARKS_TEXTS.closedYear });
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('unlock', e.id, requestId);
  const prior = priorAnswer<UnlockAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const body = input as Partial<MarksUnlockInputDto>;
  const classId = typeof body.classId === 'string' ? body.classId : '';
  if (!marksClassIds(x.db, e).includes(classId)) throw err('VALIDATION_ERROR', { fields: { classId: 'Choose a class of this exam.' } });
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < MARK_UNLOCK_REASON_MIN || reason.length > MARK_UNLOCK_REASON_MAX) throw err('REASON_REQUIRED', { message: MARKS_TEXTS.unlockReasonNeeded, fields: { reason: MARKS_TEXTS.unlockReasonNeeded } });
  const lock = classLockOf(x.db, e.id, classId);
  // the exam stage alone can lock a class (a whole exam stage with no rows): not a lock the Principal can undo class by class
  if (!lock) throw err('NOT_LOCKED');
  if (classPublished(x.db, e, classId)) throw err('RESULT_PUBLISHED');
  lock.unlockedBy = x.person.id;
  lock.unlockedAt = x.now;
  lock.unlockReason = reason;
  setStage(x.db, e);
  onClassUnlocked(x.db, e, classId, x.now);
  const label = classLabelById(x.db, classId);
  const sheets = sheetsOfExam(x.db, e.id).filter((s) => s.classId === classId);
  recordHistory(x, sheets, 'unlocked', reason, `Unlocked ${label}`);
  const cls = classOf(x.db, classId);
  const cell = cls ? coordinatorsCovering(x.db, x.school.id, cls, x.today) : [];
  const told = staffMessage(x, [...cell, ...sheets.map((s) => ownerOf(x.db, s, x.today).personId)], MARKS_TEXTS.notifyUnlocked(e.name, label, reason));
  logEvent('marks_unlocked', `${e.name}: ${label}: ${reason}`, x.person.id);
  const answer: UnlockAnswer = { examId: e.id, classId, label, teachersTold: told, duplicate: false, message: MARKS_TEXTS.unlocked(label) };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  return answer;
}

export { plural };
