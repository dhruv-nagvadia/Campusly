import type {
  MarksDeadlineInputDto,
  MarksDeadlineResultDto,
  MarksExportInputDto,
  MarksNoTeacherDto,
  MarksOpenInputDto,
  MarksOpenResultDto,
  MarksReminderRunDto,
} from '@/api/dto/marks';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { chatCsv } from '@/domain/chat';
import {
  MARKS_ERRORS,
  MARKS_EXPORT_KINDS,
  MARKS_TEXTS,
  MARK_DEADLINE_REASON_MAX,
  MARK_OPEN_EARLY_REASON_MAX,
  MARK_OPEN_EARLY_REASON_MIN,
  MARK_SHEET_PART_LABELS,
  markValueText,
  shortDayText,
  type MarksExportKind,
} from '@/domain/marks';
import { id } from '@/lib/ids';
import type { ExamRecord, MarkOpenRecord, MarkSheetRecord } from './db';
import { examSetupReady } from './examCore';
import { forbidden, notFound } from './http';
import { cellCovers, readsProgress } from './marksAccess';
import {
  classLabelById,
  classOpenBlock,
  divisionLabel,
  err,
  lastPaperDate,
  marksClassIds,
  marksCountsFor,
  openOf,
  opensOf,
  ownerOf,
  papersToCome,
  planSheets,
  priorAnswer,
  rememberAnswer,
  requestKey,
  roleOnSheet,
  sheetLabel,
  sheetOfSpec,
  sheetState,
  sheetsOfExam,
  subjectNameOf,
  tellPerson,
  validRequestId,
  rosterIndex,
  type MarksX,
} from './marksCore';
import { changeDto, payloadOf, valueText } from './marksChange';
import { moderationDto } from './marksModeration';
import { registerCsvRows, registerDto } from './marksRegister';
import { runMarksRemindersNow } from './marksReminders';
import { classViewDto, progressRows, sheetDto, yearEditableFor } from './marksViews';
import { logEvent } from './services';

/**
 * Opening marks entry, moving the deadline, the reminder run and the exports (Flow 15b-1, b1 and b2). Opening is the only place sheets are created
 * (reads never create them); it writes the exam stage `marks_entry` and clears the setup reopen of 15a (MC18).
 */

export { marksCountsFor };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (v: unknown): v is string => typeof v === 'string' && ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** The gate every exam level write passes: who, which scope, the school lock, the year and the exam lock (MC14). */
function needExamWrite(x: MarksX, e: ExamRecord): void {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  if (!x.acc.cell) throw forbidden('NOT_ALLOWED', x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : MARKS_TEXTS.roleCannotOpen);
  if (!cellCovers(x.acc, e.groupId)) throw forbidden('OUT_OF_SCOPE', MARKS_ERRORS.OUT_OF_SCOPE.message);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const y = workYearOfExam(x, e);
  if (!yearEditableFor(y)) throw err('YEAR_CLOSED', { message: MARKS_TEXTS.closedYear });
  if (e.stage === 'locked' || e.stage === 'published') throw err('EXAM_LOCKED', { message: MARKS_TEXTS.lockedSheet });
}

function workYearOfExam(x: MarksX, e: ExamRecord) {
  const y = x.db.academicYears.find((v) => v.id === e.yearId);
  if (!y) throw notFound('This academic year was not found.');
  return y;
}

/* ---------- open ---------- */

type OpenAnswer = Omit<MarksOpenResultDto, never>;

export function openMarksEntry(x: MarksX, e: ExamRecord, input: MarksOpenInputDto): MarksOpenResultDto {
  needExamWrite(x, e);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('open', e.id, requestId);
  const prior = priorAnswer<OpenAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const body = input as Partial<MarksOpenInputDto>;
  const all = marksClassIds(x.db, e);
  const asked = Array.isArray(body.classIds) ? [...new Set(body.classIds.map((c) => String(c)))] : [];
  if (asked.length === 0) throw err('VALIDATION_ERROR', { fields: { classIds: 'Choose at least one class.' } });
  if (asked.some((c) => !all.includes(c))) {
    if (all.length === 0) throw err('NO_PAPERS');
    throw err('VALIDATION_ERROR', { fields: { classIds: 'Choose classes of this exam.' } });
  }
  const setup = examSetupReady(x.db, e);
  if (!setup.ok) throw err('SETUP_NOT_READY', { message: setup.reasons[0] ?? MARKS_TEXTS.notReadyExam, details: { reasons: setup.reasons } });
  const resume = !!e.reopen;
  const fresh = asked.filter((c) => !openOf(x.db, e.id, c));
  for (const c of asked) {
    const block = classOpenBlock(x.db, e, c);
    if (block) throw err('NO_PAPERS', { message: block });
  }
  if (!validDay(body.deadline)) throw err('VALIDATION_ERROR', { fields: { deadline: 'Choose the last day for entering marks.' } });
  if (body.deadline < x.today) throw err('DEADLINE_PAST', { fields: { deadline: MARKS_TEXTS.deadlinePast } });
  const early = fresh.filter((c) => papersToCome(e, c, x.today));
  const reason = typeof body.openEarlyReason === 'string' ? body.openEarlyReason.trim() : '';
  if (early.length > 0) {
    const classes = early.map((c) => ({ classId: c, label: classLabelById(x.db, c), lastPaperDate: lastPaperDate(e, c) }));
    if (reason === '') throw err('PAPERS_NOT_OVER', { message: MARKS_TEXTS.openEarlyNeeded, details: { classes } });
    if (reason.length < MARK_OPEN_EARLY_REASON_MIN || reason.length > MARK_OPEN_EARLY_REASON_MAX) {
      throw err('VALIDATION_ERROR', { fields: { openEarlyReason: MARKS_TEXTS.openEarlyReason } });
    }
  }
  if (fresh.length === 0 && !resume) throw err('ALREADY_OPEN');

  const created: MarkSheetRecord[] = [];
  for (const classId of asked) {
    if (!openOf(x.db, e.id, classId)) {
      const rec: MarkOpenRecord = {
        id: id('mko'),
        schoolId: x.school.id,
        yearId: e.yearId,
        examId: e.id,
        classId,
        openedAt: x.now,
        openedBy: x.person.id,
        openedOn: x.today,
        deadline: body.deadline,
        deadlineHistory: [],
        ...(early.includes(classId) && reason ? { earlyReason: reason } : {}),
      };
      x.db.markOpens.push(rec);
    }
    for (const spec of planSheets(x.db, e, classId)) {
      if (sheetOfSpec(x.db, e, spec)) continue;
      const s: MarkSheetRecord = {
        id: id('mks'),
        schoolId: x.school.id,
        yearId: e.yearId,
        examId: e.id,
        classId,
        divisionId: spec.divisionId,
        subjectId: spec.paper.subjectId,
        part: spec.part,
        paperId: spec.paper.id,
        submitted: false,
        version: 0,
        revision: 0,
        submittedBy: null,
        submittedAt: null,
        firstSavedAt: null,
        lastSavedAt: null,
        lastSavedBy: null,
        lastOwnerId: null,
        values: {},
      };
      x.db.markSheets.push(s);
      created.push(s);
    }
  }
  e.stage = 'marks_entry';
  delete e.reopen;

  // one message per teacher however many new sheets: sheets with no teacher are a list, not an error (M4)
  const noTeacher: MarksNoTeacherDto[] = [];
  const told = new Set<string>();
  for (const s of created) {
    const o = ownerOf(x.db, s, x.today);
    if (!o.staffId) {
      noTeacher.push({ classId: s.classId, divisionId: s.divisionId, divisionLabel: divisionLabel(x.db, s.divisionId), subjectId: s.subjectId, subjectName: subjectNameOf(x.db, s.subjectId), part: s.part, partLabel: MARK_SHEET_PART_LABELS[s.part] });
    } else if (o.personId && !told.has(o.personId) && tellPerson(x.db, o.personId, MARKS_TEXTS.notifyOpened(e.name, shortDayText(body.deadline)))) {
      told.add(o.personId);
    }
  }
  const classes = asked.length;
  const message = resume ? MARKS_TEXTS.resumed(created.length) : created.length === 0 ? MARKS_TEXTS.openedNoNew : MARKS_TEXTS.opened(created.length, classes);
  logEvent('marks_opened', `${e.name}: ${classes} ${classes === 1 ? 'class' : 'classes'}, ${created.length} sheets, deadline ${body.deadline}${reason ? `, early: ${reason}` : ''}`, x.person.id);
  const answer: OpenAnswer = {
    examId: e.id,
    openedClassIds: asked,
    sheetsCreated: created.length,
    noTeacher,
    deadline: body.deadline,
    teachersTold: told.size,
    duplicate: false,
    message,
  };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  return answer;
}

/* ---------- deadline ---------- */

type DeadlineAnswer = MarksDeadlineResultDto;

export function extendMarksDeadline(x: MarksX, e: ExamRecord, input: MarksDeadlineInputDto): MarksDeadlineResultDto {
  needExamWrite(x, e);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('deadline', e.id, requestId);
  const prior = priorAnswer<DeadlineAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  const body = input as Partial<MarksDeadlineInputDto>;
  const opens = opensOf(x.db, e.id);
  if (opens.length === 0) throw err('NOT_OPEN');
  const targets = body.classId ? opens.filter((o) => o.classId === body.classId) : opens;
  if (body.classId && targets.length === 0) throw err(all(x, e).includes(body.classId) ? 'NOT_OPEN' : 'VALIDATION_ERROR', { fields: { classId: 'Choose a class that is open.' } });
  if (!validDay(body.deadline)) throw err('VALIDATION_ERROR', { fields: { deadline: 'Choose the new last day.' } });
  if (body.deadline < x.today) throw err('DEADLINE_PAST', { fields: { deadline: MARKS_TEXTS.deadlinePast } });
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length > MARK_DEADLINE_REASON_MAX) throw err('VALIDATION_ERROR', { fields: { reason: `Use at most ${MARK_DEADLINE_REASON_MAX} characters.` } });
  const previous = targets.map((o) => o.deadline).sort()[0] ?? null;
  for (const o of targets) {
    if (o.deadline !== body.deadline) o.deadlineHistory.push({ deadline: o.deadline, by: x.person.id, at: x.now, ...(reason ? { reason } : {}) });
    o.deadline = body.deadline;
  }
  const idx = rosterIndex(x.db, e.yearId);
  const told = new Set<string>();
  let pending = 0;
  for (const s of sheetsOfExam(x.db, e.id)) {
    if (!targets.some((o) => o.classId === s.classId)) continue;
    if (sheetState(x.db, e, s, idx, x.today).done) continue;
    pending += 1;
    const o = ownerOf(x.db, s, x.today);
    if (o.personId && !told.has(o.personId) && tellPerson(x.db, o.personId, MARKS_TEXTS.notifyExtended(e.name, shortDayText(body.deadline)))) told.add(o.personId);
  }
  logEvent('marks_deadline', `${e.name}: deadline ${body.deadline}${reason ? ` (${reason})` : ''}`, x.person.id);
  const answer: DeadlineAnswer = {
    examId: e.id,
    deadline: body.deadline,
    previousDeadline: previous,
    teachersTold: told.size,
    duplicate: false,
    message: pending === 0 ? MARKS_TEXTS.deadlineNothingPending : MARKS_TEXTS.deadlineExtended(shortDayText(body.deadline)),
  };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  return answer;
}

const all = (x: MarksX, e: ExamRecord): string[] => marksClassIds(x.db, e);

/* ---------- reminders ---------- */

export function runReminders(x: MarksX): MarksReminderRunDto {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  if (!x.acc.cell) throw forbidden('NOT_ALLOWED', x.acc.kind === 'office' ? MARKS_TEXTS.officeRead : MARKS_TEXTS.roleCannotOpen);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  return runMarksRemindersNow(x.db, x.school, x.now);
}

/* ---------- export ---------- */

const csvFile = (parts: string[]): string => `${parts.map((p) => p.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')).filter(Boolean).join('-')}.csv`;

export function exportMarks(x: MarksX, input: MarksExportInputDto): ExportResultDto {
  const body = input as Partial<MarksExportInputDto>;
  validRequestId(body.clientRequestId);
  const kind = body.kind as MarksExportKind | undefined;
  if (!kind || !(MARKS_EXPORT_KINDS as readonly string[]).includes(kind)) throw err('VALIDATION_ERROR', { fields: { kind: 'Choose what to export.' } });
  if (body.format !== 'csv' && body.format !== 'print') throw err('VALIDATION_ERROR', { fields: { format: 'Choose csv or print.' } });
  const e = x.db.exams.find((v) => v.id === body.examId && v.schoolId === x.school.id);
  if (!e) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
  const print = body.format === 'print';
  const done = (fileName: string, csv: string | null, rows: number, what: string): ExportResultDto => {
    logEvent(print ? 'marks_printed' : 'marks_exported', `${what} of ${e.name}${print ? '' : `: ${rows} rows`}`, x.person.id);
    return { fileName, csv: print ? null : csv, message: print ? `Print recorded. ${rows} rows.` : `Report exported. ${rows} rows.` };
  };
  if (kind === 'progress' || kind === 'pending') {
    if (!readsProgress(x.acc)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
    if (!(x.acc.all || x.acc.kind === 'office' || x.acc.kind === 'trustee' || cellCovers(x.acc, e.groupId))) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
    let rows = progressRows(x, e, body.classId);
    if (kind === 'pending') rows = rows.filter((r) => r.status !== 'submitted' && r.status !== 'locked');
    const withAverage = x.acc.seeAverages;
    const csv = chatCsv(
      ['Class', 'Division', 'Subject', 'Part', 'Teacher', 'Entered', 'Status', 'Deadline', ...(withAverage ? ['Average'] : [])],
      rows.map((r) => [
        r.classLabel,
        r.divisionLabel,
        r.subjectName,
        r.part === 'whole' ? '' : r.partLabel,
        r.teacher?.name ?? 'No teacher allocated',
        r.enteredText,
        r.statusLabel + (r.overdue ? ' (overdue)' : ''),
        r.deadline ?? '',
        ...(withAverage ? [r.averageMarks === null ? '' : String(r.averageMarks)] : []),
      ]),
    );
    return done(csvFile(['marks', kind, e.name, body.classId ? classLabelById(x.db, body.classId) : '']), csv, rows.length, kind === 'pending' ? 'Pending list' : 'Progress list');
  }
  if (kind === 'sheet') {
    const s = x.db.markSheets.find((v) => v.id === body.sheetId && v.examId === e.id && v.schoolId === x.school.id);
    if (!s) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
    if (x.acc.kind === 'trustee' || x.acc.kind === 'office') throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
    const role = roleOnSheet(x, e, s);
    if (!role.sees) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
    const dto = sheetDto(x, e, s);
    const csv = chatCsv(
      ['Roll number', 'Admission number', 'Student name', ...dto.components.map((c) => `${c.name} (${c.max})`), 'Total'],
      dto.students.map((r) => [r.roll === null ? '' : String(r.roll), r.admissionNo, r.name, ...r.cells.map((c) => markValueText(c.value)), r.total.marks === null ? '' : String(r.total.marks)]),
    );
    return done(csvFile(['marks', sheetLabel(x.db, s), e.name]), csv, dto.students.length, `Sheet ${sheetLabel(x.db, s)}`);
  }
  if (kind === 'register') {
    if (!body.divisionId) throw err('VALIDATION_ERROR', { fields: { divisionId: 'Choose a division.' } });
    const dto = registerDto(x, { examId: e.id, divisionId: body.divisionId });
    if (dto.divisionId !== body.divisionId) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
    const lines = registerCsvRows(dto);
    const [head, ...rows] = lines;
    return done(csvFile(['marks', 'register', dto.divisionLabel ?? '', e.name]), chatCsv(head ?? [], rows), rows.length, `Marks register ${dto.divisionLabel ?? ''}`);
  }
  if (kind === 'moderation') {
    const dto = moderationDto(x, { examId: e.id, ...(body.classId ? { classId: body.classId } : {}) });
    if (!dto.exam || dto.exam.id !== e.id) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
    const csv = chatCsv(
      ['Student', 'Division', 'Subject', 'Total', 'Grace', 'New total', 'Pass mark', 'Given by', 'Status', 'Note'],
      [
        ...dto.lines.filter((l) => l.grace === 0).map((l) => [l.studentName, l.divisionLabel, l.subjectName, String(l.total), '', '', String(l.passMark), '', l.needText, '']),
        ...dto.history.map((h) => [h.studentName, h.divisionLabel, h.subjectName, String(h.originalTotal), String(h.grace), String(h.newTotal), String(h.passMarkAtTime), h.byName, h.active ? 'Given' : 'Removed', h.reason ?? '']),
      ],
    );
    return done(csvFile(['marks', 'grace', dto.classLabel ?? '', e.name]), csv, dto.lines.length + dto.history.length, `Grace record ${dto.classLabel ?? ''}`);
  }
  if (kind === 'changes') {
    if (!x.acc.cell && x.acc.kind !== 'trustee') throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
    if (!(x.acc.all || x.acc.kind === 'trustee' || cellCovers(x.acc, e.groupId))) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
    const reqs = x.db.approvalRequests.filter((r) => payloadOf(r)?.examId === e.id && (!body.classId || payloadOf(r)?.classId === body.classId)).sort((a, b) => a.createdAt - b.createdAt);
    const csv = chatCsv(
      ['Request', 'Student', 'Division', 'Subject', 'Part', 'Old mark', 'New mark', 'Status', 'Asked by', 'Decided by', 'Reason'],
      reqs.map((r) => {
        const p = payloadOf(r);
        const d = changeDto(r);
        return [d?.no ?? '', p?.studentName ?? '', divisionLabel(x.db, p?.divisionId ?? ''), subjectNameOf(x.db, p?.subjectId ?? ''), p?.componentName ?? '', valueText(p?.oldValue ?? null), valueText(p?.newValue ?? null), d?.status ?? '', r.makerName, d?.decidedByName ?? '', p?.reason ?? ''];
      }),
    );
    return done(csvFile(['marks', 'changes', e.name]), csv, reqs.length, 'Marks change log');
  }
  // student_wise
  if (!body.divisionId) throw err('VALIDATION_ERROR', { fields: { divisionId: 'Choose a division.' } });
  const view = classViewDto(x, body.divisionId, e.id);
  const csv = chatCsv(
    ['Roll number', 'Student name', ...view.subjects.map((s) => s.subjectName), 'Note'],
    view.students.map((r) => [
      r.roll === null ? '' : String(r.roll),
      r.name,
      ...view.subjects.map((s) => {
        const c = r.cells.find((v) => v.subjectId === s.subjectId);
        return !c || c.marks === null ? (c?.code ?? '') : `${c.marks}/${c.max}`;
      }),
      r.left ? r.left.text : (r.absentText ?? ''),
    ]),
  );
  return done(csvFile(['marks', 'student-wise', view.divisionLabel, e.name]), csv, view.students.length, `Student wise grid ${view.divisionLabel}`);
}
