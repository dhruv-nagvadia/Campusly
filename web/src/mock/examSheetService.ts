import type {
  DatePaperInputDto,
  DateSheetPostponeInputDto,
  DateSheetPostponeResultDto,
  DateSheetSaveInputDto,
  DateSheetSaveResultDto,
  DateSheetSendInputDto,
  DateSheetSendPreviewDto,
  DateSheetSendResultDto,
  DateSheetSuggestClassDto,
  DateSheetSuggestDto,
  DateSheetSuggestInputDto,
  PaperSyllabusInputDto,
  PaperSyllabusResultDto,
} from '@/api/dto/examSheet';
import type { ExamProblemDto } from '@/api/dto/exams';
import { shortDate } from '@/domain/calendar';
import { timeText } from '@/domain/communication';
import { CHANGE_REASON_MAX, changeMessage, DS_TEXTS, isTime, isUrgentChange, PAPER_ROOM_MAX, reportingFor, sentMessage, SHORT_NOTICE_REASON_MAX, SHORT_NOTICE_REASON_MIN, SUGGEST_MINUTES, SUGGEST_MINUTES_BOARD, SUGGEST_START, suggestSchedule, SYLLABUS_CHAPTERS_MAX, SYLLABUS_TEXT_MAX, toMin, type ChangeFact, daysToFirst } from '@/domain/examSchedule';
import { EXAM_TEXTS } from '@/domain/exams';
import { eachDate } from '@/domain/academic';
import { id } from '@/lib/ids';
import { holdUntilFor, resolveAudience } from './communicationDelivery';
import { removeSourceEntry, upsertSourceEntry } from './calendarService';
import type { ClassRecord, ExamChangeRecord, ExamPaperRecord, ExamRecord, MockDb, SchoolRecord } from './db';
import { audit, classLabel, classesOfYear, fail, invalid, needGroupWrite, needNoLock, needYearOpen, settingsOf, tellExamCell, type ExamX } from './examCore';
import { notifyClasses, studentsToTell } from './examNotify';
import { allottedStaff, classById, classChecks, dayOffFor, ensureSheet, firstLast, papersOfClass, sheetOf, subjectNameOf, yearOfExam } from './examSheetCore';
import { examHasSheet, sheetAccess, syllabusOfPaper } from './examSheetViews';
import { replaceTickets } from './examTicketService';
import { examOrThrow, visibleClassIds } from './examViews';
import { forbidden } from './http';

/**
 * Writes on the date sheet (Flow 15a-2, R17 to R23, R37): save the rows of a class (Draft as typed; a Sent sheet checks first, writes the change log,
 * tells the class and replaces the hall tickets), suggest dates, send, postpone a whole day, and the syllabus of a paper. The Exam entry of the class
 * on the school calendar follows every save through the calendar hook, silently (D10).
 */

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const validDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/* ---------- gates ---------- */

function gate(x: ExamX, examId: string | undefined, classId: string | undefined): { e: ExamRecord; cls: ClassRecord } {
  needNoLock(x);
  const e = examOrThrow(x, examId);
  needGroupWrite(x, e.groupId);
  const y = yearOfExam(x.db, e);
  if (y) needYearOpen(y);
  if (!examHasSheet(e)) throw fail(409, 'NO_DATE_SHEET', DS_TEXTS.internalNoSheet);
  const cls = classById(x.db, classId ?? '');
  if (!cls || !e.classIds.includes(cls.id) || !visibleClassIds(x, e).includes(cls.id)) throw fail(404, 'NOT_FOUND', 'This class was not found in the exam.');
  return { e, cls };
}

const failedRows = (db: MockDb, e: ExamRecord, papers: readonly ExamPaperRecord[], today: string, allowTwo: boolean): { paperId: string; subject: string; text: string }[] => {
  const checks = classChecks(db, e, papers, today, allowTwo);
  return papers.flatMap((p) => (checks[p.id] ?? []).filter((c) => c.state === 'fail').map((c) => ({ paperId: p.id, subject: subjectNameOf(db, p.subjectId), text: c.text })));
};

const checksFailed = (rows: { paperId: string; subject: string; text: string }[]) => fail(400, 'CHECKS_FAILED', DS_TEXTS.checksFailed, undefined, { rows });

/* ---------- the change set of one class ---------- */

type PaperPatch = Partial<Pick<ExamPaperRecord, 'date' | 'start' | 'end' | 'reporting' | 'room' | 'syllabus'>>;

const syllabusKey = (s: ExamPaperRecord['syllabus']): string => (s ? `${s.chapters.map((c) => c.id).join(',')}|${s.text.trim()}` : '|');

function factsOf(db: MockDb, before: ExamPaperRecord, patch: PaperPatch): ChangeFact[] {
  const subject = subjectNameOf(db, before.subjectId);
  const out: ChangeFact[] = [];
  const next = (k: 'date' | 'start' | 'end' | 'reporting' | 'room'): string => (k in patch ? ((patch[k] as string | undefined) ?? '') : (before[k] ?? ''));
  const oldDate = before.date ?? '';
  const newDate = next('date');
  if (!oldDate && newDate) out.push({ subject, field: 'added', old: '', new: newDate });
  else if (oldDate && !newDate) out.push({ subject, field: 'removed', old: oldDate, new: '' });
  else if (oldDate !== newDate) out.push({ subject, field: 'date', old: oldDate, new: newDate });
  if (oldDate && newDate) {
    for (const k of ['start', 'end', 'reporting', 'room'] as const) {
      const o = before[k] ?? '';
      const n = next(k);
      if (o !== n) out.push({ subject, field: k, old: o, new: n });
    }
  }
  if ('syllabus' in patch && syllabusKey(before.syllabus) !== syllabusKey(patch.syllabus)) out.push({ subject, field: 'syllabus', old: '', new: '' });
  return out;
}

function applyPatch(p: ExamPaperRecord, patch: PaperPatch): void {
  for (const k of ['date', 'start', 'end', 'reporting', 'room'] as const) {
    if (!(k in patch)) continue;
    const v = patch[k];
    if (v === undefined || v === '') delete p[k];
    else p[k] = v;
  }
  if ('syllabus' in patch) {
    if (patch.syllabus && (patch.syllabus.chapters.length > 0 || patch.syllabus.text.trim())) p.syllabus = { chapters: patch.syllabus.chapters, text: patch.syllabus.text.trim() };
    else delete p.syllabus;
    delete p.suggested;
  }
}

/** Sets the exam's own from and to dates from the papers when it has none (the date sheet gives them). */
function followRange(e: ExamRecord): void {
  const r = firstLast(e);
  if (r && (e.from === null || e.to === null)) {
    e.from = r.first;
    e.to = r.last;
  }
}

/** The Exam entry of the class on the school calendar follows the Sent date sheet (R37, D7). Silent: the date sheet message is the one families get. */
export function syncCalendar(db: MockDb, school: SchoolRecord, e: ExamRecord, classId: string, now: number): void {
  const sheet = sheetOf(db, e.id, classId);
  if (!sheet || sheet.status !== 'sent') return;
  const r = firstLast(e, classId);
  const sourceId = `${e.id}:${classId}`;
  if (!r) {
    removeSourceEntry(db, school, 'exam', sourceId, now, { silent: true });
    return;
  }
  upsertSourceEntry(db, school, { source: 'exam', sourceId, title: e.name, from: r.first, to: r.last, classIds: [classId], showToParents: true, silent: true }, now);
}

interface CommitResult {
  changes: number;
  told: DateSheetSaveResultDto['told'];
  ticketsReplaced: number;
  version: number;
}

/**
 * Applies patches to the papers of one class. A Draft sheet just changes. A Sent sheet writes the change log, raises the version, sends ONE message
 * to the class listing every edit, replaces the hall tickets and refreshes the calendar entry (R22).
 */
export function commitClass(x: ExamX, e: ExamRecord, classId: string, patches: Map<string, PaperPatch>, o: { reason?: string; allowTwo?: boolean }): CommitResult {
  const { db, school } = x;
  const sheet = ensureSheet(db, e, classId, x.now);
  const cls = classById(db, classId) as ClassRecord;
  const label = classLabel(cls, classesOfYear(db, school.id, e.yearId));
  const facts: { paperId: string; fact: ChangeFact; urgent: boolean }[] = [];
  for (const [paperId, patch] of patches) {
    const p = e.papers.find((v) => v.id === paperId);
    if (!p) continue;
    const before = { ...p };
    const f = factsOf(db, before, patch);
    const urgent = f.length > 0 && isUrgentChange(x.now, { date: before.date ?? null, start: before.start ?? null }, { date: 'date' in patch ? (patch.date ?? null) || null : (before.date ?? null), start: 'start' in patch ? (patch.start ?? null) || null : (before.start ?? null) });
    for (const fact of f) facts.push({ paperId, fact, urgent });
    applyPatch(p, patch);
  }
  if (o.allowTwo !== undefined) sheet.allowTwo = o.allowTwo;
  sheet.updatedAt = x.now;
  followRange(e);
  e.updatedBy = x.person.id;
  e.updatedAt = x.now;
  if (sheet.status === 'draft' || facts.length === 0) {
    if (sheet.status === 'sent') syncCalendar(db, school, e, classId, x.now);
    return { changes: 0, told: null, ticketsReplaced: 0, version: sheet.version };
  }
  sheet.version += 1;
  sheet.updatedAt = x.now;
  const urgent = facts.some((f) => f.urgent);
  const notice = notifyClasses(db, school, e, [classId], { kind: 'changed', text: changeMessage(label, facts.map((f) => f.fact)), urgent, version: sheet.version }, x.now);
  const replaced = replaceTickets(db, school, e, classId, sheet.version, x.now, x.person.name);
  const newTicket = replaced > 0 ? sheet.version : null;
  const reason = o.reason?.trim() ? o.reason.trim() : undefined;
  for (const f of facts) {
    const rec: ExamChangeRecord = {
      id: id('exh'),
      schoolId: school.id,
      examId: e.id,
      classId,
      paperId: f.paperId,
      subject: f.fact.subject,
      field: f.fact.field,
      old: f.fact.old,
      new: f.fact.new,
      by: x.person.name,
      at: x.now,
      version: sheet.version,
      families: notice.families,
      urgent: f.urgent,
      ticketVersion: newTicket,
      ...(reason ? { reason } : {}),
    };
    db.examChanges.push(rec);
  }
  syncCalendar(db, school, e, classId, x.now);
  audit(x, 'exam_datesheet_changed', `${e.name} ${label}: ${facts.map((f) => `${f.fact.subject} ${f.fact.field} ${f.fact.old || '-'} to ${f.fact.new || '-'}`).join('; ')}${urgent ? ' (urgent)' : ''}, ${notice.families} families told`);
  return { changes: facts.length, told: { families: notice.families, students: notice.students, urgent, heldUntil: notice.heldUntil ?? null }, ticketsReplaced: replaced, version: sheet.version };
}

/* ---------- save (R22) ---------- */

function validateRows(x: ExamX, e: ExamRecord, classId: string, input: DateSheetSaveInputDto): Map<string, PaperPatch> {
  const rows = Array.isArray(input?.rows) ? input.rows : null;
  if (!rows) throw invalid('rows', 'Send the papers of the date sheet.');
  const settings = settingsOf(x.db, x.school.id);
  const papers = papersOfClass(e, classId);
  const out = new Map<string, PaperPatch>();
  rows.forEach((rr, i) => {
    const r = (isRecord(rr) ? rr : {}) as Partial<DatePaperInputDto>;
    const f = (n: string): string => `rows.${i}.${n}`;
    const p = papers.find((v) => v.id === r.paperId);
    if (!p) throw invalid(f('paperId'), 'This paper is not in the class.');
    if (out.has(p.id)) throw invalid(f('paperId'), 'This paper is listed twice.');
    const date = r.date === null || r.date === undefined || r.date === '' ? null : r.date;
    if (date !== null && !validDay(date)) throw invalid(f('date'), 'Choose a valid date.');
    const start = r.start === null || r.start === undefined || r.start === '' ? null : r.start;
    const end = r.end === null || r.end === undefined || r.end === '' ? null : r.end;
    if (start !== null && !isTime(start)) throw invalid(f('start'), 'Enter the time as hours and minutes.', 'TIME_ORDER');
    if (end !== null && !isTime(end)) throw invalid(f('end'), 'Enter the time as hours and minutes.', 'TIME_ORDER');
    if (start !== null && end !== null && toMin(end) <= toMin(start)) throw invalid(f('end'), 'The end time must be after the start time.', 'TIME_ORDER');
    const room = typeof r.room === 'string' ? r.room.trim() : '';
    if (room.length > PAPER_ROOM_MAX) throw invalid(f('room'), `Room can be up to ${PAPER_ROOM_MAX} characters.`);
    let reporting: string | null = r.reporting === null || r.reporting === undefined || r.reporting === '' ? null : r.reporting;
    if (reporting !== null && !isTime(reporting)) throw invalid(f('reporting'), 'Enter the time as hours and minutes.', 'TIME_ORDER');
    if (reporting === null && start !== null) reporting = reportingFor(start, settings.reportingMinutes);
    if (reporting !== null && start !== null && toMin(reporting) >= toMin(start)) throw invalid(f('reporting'), 'The reporting time must be before the start time.', 'TIME_ORDER');
    out.set(p.id, date === null ? { date: '', start: '', end: '', reporting: '', room } : { date, start: start ?? '', end: end ?? '', reporting: reporting ?? '', room });
  });
  return out;
}

export function saveDateSheet(x: ExamX, examId: string | undefined, classId: string | undefined, input: DateSheetSaveInputDto): DateSheetSaveResultDto {
  const { db } = x;
  const { e, cls } = gate(x, examId, classId);
  const sheet = sheetOf(db, e.id, cls.id);
  const patches = validateRows(x, e, cls.id, input);
  if (typeof input?.reason === 'string' && input.reason.trim().length > CHANGE_REASON_MAX) throw invalid('reason', `The reason can be up to ${CHANGE_REASON_MAX} characters.`);
  const allowTwo = typeof input?.allowTwo === 'boolean' ? input.allowTwo : !!sheet?.allowTwo;
  // keep only the rows that really change something
  for (const [pid, patch] of [...patches]) {
    const p = e.papers.find((v) => v.id === pid) as ExamPaperRecord;
    const same = (['date', 'start', 'end', 'reporting', 'room'] as const).every((k) => (patch[k] ?? '') === (p[k] ?? ''));
    if (same) patches.delete(pid);
  }
  const sent = sheet?.status === 'sent';
  const after = papersOfClass(e, cls.id).map((p) => {
    const pt = patches.get(p.id);
    if (!pt) return p;
    const c = { ...p };
    applyPatch(c, pt);
    return c;
  });
  if (sent) {
    for (const [pid] of patches) {
      const p = e.papers.find((v) => v.id === pid) as ExamPaperRecord;
      if (p.date && p.date < x.today) throw fail(409, 'PAPER_OVER', DS_TEXTS.paperOver, undefined, { paperId: pid });
    }
    const bad = failedRows(db, e, after, x.today, allowTwo).filter((r) => patches.has(r.paperId) || true);
    if (bad.length > 0) throw checksFailed(bad);
  }
  const warnings: ExamProblemDto[] = [];
  if (!sent && patches.size === 0 && allowTwo === !!sheet?.allowTwo) return { message: 'Nothing changed.', version: sheet?.version ?? 0, changes: 0, told: null, ticketsReplaced: 0, warnings, duplicate: false };
  const r = commitClass(x, e, cls.id, patches, { ...(input?.reason ? { reason: input.reason } : {}), allowTwo });
  if (!sent) audit(x, 'exam_datesheet_saved', `${e.name} ${classLabel(cls, classesOfYear(db, x.school.id, e.yearId))}: ${patches.size} rows, draft`);
  const checks = classChecks(db, e, papersOfClass(e, cls.id), x.today, allowTwo);
  for (const p of papersOfClass(e, cls.id)) for (const c of checks[p.id] ?? []) if (c.state !== 'ok' && c.code === 'outside_exam') warnings.push({ code: c.code, message: `${subjectNameOf(db, p.subjectId)}: ${c.text}.`, ref: p.id });
  const message = sent ? (r.changes === 0 ? 'Nothing changed.' : `Saved. ${r.told ? `${r.told.families} ${r.told.families === 1 ? 'family' : 'families'} told.` : ''}`.trim()) : 'Draft saved. Parents cannot see it yet.';
  return { message, version: r.version, changes: r.changes, told: r.told, ticketsReplaced: r.ticketsReplaced, warnings, duplicate: false };
}

/* ---------- suggest dates (R18) ---------- */

export function suggestDates(x: ExamX, examId: string | undefined, input: DateSheetSuggestInputDto): DateSheetSuggestDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  if (!examHasSheet(e)) throw fail(409, 'NO_DATE_SHEET', DS_TEXTS.internalNoSheet);
  const acc = sheetAccess(x, e);
  if (!acc.edit) throw forbidden('NOT_ALLOWED', acc.reason ?? EXAM_TEXTS.roleRead);
  if (!e.from || !e.to) throw invalid('exam', 'Give the exam a first and a last date first (Exam setup).', 'DATE_RANGE');
  const y = yearOfExam(db, e);
  if (!y) throw fail(404, 'NOT_FOUND', 'This exam was not found.');
  const off = dayOffFor(db, y);
  const days = eachDate(e.from, e.to).filter((d) => !off(d));
  const ids = Array.isArray(input?.classIds) && input.classIds.length > 0 ? input.classIds : e.classIds;
  const all = classesOfYear(db, e.schoolId, e.yearId);
  const classes: DateSheetSuggestClassDto[] = [];
  for (const cid of ids) {
    const cls = classById(db, cid);
    if (!cls || !e.classIds.includes(cid)) throw invalid('classIds', 'Choose classes of this exam.');
    const papers = papersOfClass(e, cid).slice().sort((a, b) => rank(db, a) - rank(db, b));
    const minutes = cls.key === '9' || cls.key === '10' ? SUGGEST_MINUTES_BOARD : SUGGEST_MINUTES;
    const out = suggestSchedule({ papers: papers.map((p) => ({ id: p.id, name: subjectNameOf(db, p.subjectId) })), days, twoPapersADay: !!input?.twoPapersADay, start: SUGGEST_START, minutes });
    classes.push({
      classId: cid,
      label: classLabel(cls, all),
      rows: out.rows.map((r) => ({ paperId: r.paperId, subjectName: subjectNameOf(db, papers.find((p) => p.id === r.paperId)?.subjectId ?? ''), date: r.date, start: r.start, end: r.end })),
      unplaced: out.unplaced.map((u) => ({ paperId: u.id, subjectName: u.name })),
      text: out.unplaced.length > 0 ? `${out.unplaced.length} ${out.unplaced.length === 1 ? 'paper does' : 'papers do'} not fit before ${shortDate(e.to)}. Extend the exam or choose Two papers a day.` : null,
    });
  }
  return { classes };
}

/** Languages and Mathematics first (R18), then the rest in the order of the class. */
function rank(db: MockDb, p: ExamPaperRecord): number {
  const s = db.subjects.find((v) => v.id === p.subjectId);
  if (s?.type === 'language') return 0;
  if (s && /math/i.test(s.name)) return 1;
  return 2;
}

/* ---------- send (R21) ---------- */

function sendFacts(x: ExamX, e: ExamRecord, classId: string) {
  const { db, school } = x;
  const papers = papersOfClass(e, classId);
  const sheet = sheetOf(db, e.id, classId);
  const range = firstLast(e, classId);
  const settings = settingsOf(db, school.id);
  const aud = resolveAudience(db, school, e.yearId, { type: 'class', ids: [classId] });
  const days = range ? daysToFirst(x.today, range.first) : null;
  const noSyllabus = papers.filter((p) => !p.syllabus || (p.syllabus.chapters.length === 0 && !p.syllabus.text.trim())).length;
  return { papers, sheet, range, settings, aud, days, noSyllabus, short: days !== null && days < settings.noticeDays };
}

export function sendPreview(x: ExamX, examId: string | undefined, classId: string | undefined): DateSheetSendPreviewDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  const cls = classById(db, classId ?? '');
  if (!cls || !visibleClassIds(x, e).includes(cls.id)) throw fail(404, 'NOT_FOUND', 'This class was not found in the exam.');
  const f = sendFacts(x, e, cls.id);
  const y = yearOfExam(db, e);
  const acc = sheetAccess(x, e);
  const warnings: ExamProblemDto[] = [];
  let reason: string | null = null;
  const undated = f.papers.filter((p) => !p.date || !p.start || !p.end).length;
  const failed = failedRows(db, e, f.papers, x.today, !!f.sheet?.allowTwo);
  if (!examHasSheet(e)) reason = DS_TEXTS.internalNoSheet;
  else if (!acc.edit) reason = acc.reason;
  else if (f.sheet?.status === 'sent') reason = DS_TEXTS.alreadySent;
  else if (y && y.status !== 'current') reason = DS_TEXTS.yearNotCurrent;
  else if (!f.range) reason = DS_TEXTS.noDatesToSend;
  else if (undated > 0) reason = DS_TEXTS.notAllDated;
  else if (failed.length > 0) reason = DS_TEXTS.checksFailed;
  if (f.noSyllabus > 0) warnings.push({ code: 'NO_SYLLABUS', message: DS_TEXTS.noSyllabus(f.noSyllabus) });
  if (f.short && f.days !== null) warnings.push({ code: 'SHORT_NOTICE', message: DS_TEXTS.shortNotice(f.days, f.settings.noticeDays) });
  const blocked = f.short && f.settings.noticeMode === 'block' && !x.acc.principal;
  const hold = holdUntilFor(db, x.school.id, x.now);
  return {
    classId: cls.id,
    label: classLabel(cls, classesOfYear(db, e.schoolId, e.yearId)),
    examName: e.name,
    families: f.aud.familyIds.length,
    students: studentsToTell(db, x.school, e, [cls.id]),
    studentsSee: studentsToTell(db, x.school, e, [cls.id]) > 0,
    noSyllabus: f.noSyllabus,
    daysToFirst: f.days,
    noticeDays: f.settings.noticeDays,
    noticeMode: f.settings.noticeMode,
    shortNotice: f.short,
    blocked,
    blockedReason: blocked ? DS_TEXTS.shortNoticeBlocked(f.settings.noticeDays) : null,
    warnings,
    text: sentMessage(e.name, f.range?.first ?? ''),
    quietUntil: hold === null ? null : timeText(hold),
    canSend: reason === null && !blocked,
    reason,
  };
}

export function sendDateSheet(x: ExamX, examId: string | undefined, classId: string | undefined, input: DateSheetSendInputDto): DateSheetSendResultDto {
  const { db, school } = x;
  const { e, cls } = gate(x, examId, classId);
  const y = yearOfExam(db, e);
  const f = sendFacts(x, e, cls.id);
  if (f.sheet?.status === 'sent') throw fail(409, 'ALREADY_SENT', DS_TEXTS.alreadySent);
  if (y && y.status !== 'current') throw fail(409, 'YEAR_NOT_CURRENT', DS_TEXTS.yearNotCurrent);
  if (!f.range) throw fail(409, 'NOTHING_TO_SEND', DS_TEXTS.noDatesToSend);
  if (f.papers.some((p) => !p.date || !p.start || !p.end)) throw fail(409, 'NOT_ALL_DATED', DS_TEXTS.notAllDated);
  const bad = failedRows(db, e, f.papers, x.today, !!f.sheet?.allowTwo);
  if (bad.length > 0) throw checksFailed(bad);
  if (f.noSyllabus > 0 && !input?.confirmNoSyllabus) throw fail(409, 'NO_SYLLABUS_CONFIRM', DS_TEXTS.noSyllabus(f.noSyllabus), undefined, { count: f.noSyllabus });
  let reason: string | undefined;
  if (f.short && f.days !== null) {
    if (f.settings.noticeMode === 'block' && !x.acc.principal) throw fail(409, 'SHORT_NOTICE', DS_TEXTS.shortNoticeBlocked(f.settings.noticeDays), undefined, { days: f.days, need: f.settings.noticeDays, mode: 'block' });
    const r = typeof input?.shortNoticeReason === 'string' ? input.shortNoticeReason.trim() : '';
    if (r.length === 0) throw fail(409, 'SHORT_NOTICE', DS_TEXTS.shortNotice(f.days, f.settings.noticeDays), undefined, { days: f.days, need: f.settings.noticeDays, mode: f.settings.noticeMode });
    if (r.length < SHORT_NOTICE_REASON_MIN || r.length > SHORT_NOTICE_REASON_MAX) throw invalid('shortNoticeReason', `Give a reason of ${SHORT_NOTICE_REASON_MIN} to ${SHORT_NOTICE_REASON_MAX} characters.`);
    reason = r;
  }
  const sheet = ensureSheet(db, e, cls.id, x.now);
  const notice = notifyClasses(db, school, e, [cls.id], { kind: 'sent', text: sentMessage(e.name, f.range.first), version: 1 }, x.now);
  sheet.status = 'sent';
  sheet.version = 1;
  sheet.sentBy = x.person.name;
  sheet.sentAt = x.now;
  sheet.families = notice.families;
  sheet.students = notice.students;
  sheet.updatedAt = x.now;
  if (reason) sheet.shortNoticeReason = reason;
  followRange(e);
  syncCalendar(db, school, e, cls.id, x.now);
  audit(x, 'exam_datesheet_sent', `${e.name} ${classLabel(cls, classesOfYear(db, school.id, e.yearId))}: ${notice.families} families, ${notice.students} students${reason ? `, short notice: ${reason}` : ''}`);
  return { message: DS_TEXTS.sentCounts(notice.families, notice.students), version: 1, families: notice.families, students: notice.students, whatsApp: notice.whatsApp, sms: notice.sms, heldUntil: notice.heldUntil ?? null };
}

/* ---------- postpone a whole day (R23) ---------- */

export function postponeDay(x: ExamX, examId: string | undefined, input: DateSheetPostponeInputDto): DateSheetPostponeResultDto {
  const { db } = x;
  needNoLock(x);
  const e = examOrThrow(x, examId);
  needGroupWrite(x, e.groupId);
  const y = yearOfExam(db, e);
  if (y) needYearOpen(y);
  if (!examHasSheet(e)) throw fail(409, 'NO_DATE_SHEET', DS_TEXTS.internalNoSheet);
  if (!validDay(input?.fromDate)) throw invalid('fromDate', 'Choose the date to move.');
  if (!validDay(input?.toDate)) throw invalid('toDate', 'Choose the new date.');
  if (input.fromDate === input.toDate) throw invalid('toDate', 'Choose a different date.');
  if (typeof input.reason === 'string' && input.reason.trim().length > CHANGE_REASON_MAX) throw invalid('reason', `The reason can be up to ${CHANGE_REASON_MAX} characters.`);
  const moves = new Map<string, Map<string, PaperPatch>>();
  for (const cid of visibleClassIds(x, e)) {
    const hit = papersOfClass(e, cid).filter((p) => p.date === input.fromDate);
    if (hit.length > 0) moves.set(cid, new Map(hit.map((p) => [p.id, { date: input.toDate }])));
  }
  if (moves.size === 0) throw fail(409, 'NOTHING_TO_MOVE', `No paper is dated ${shortDate(input.fromDate)}.`);
  const bad: { paperId: string; subject: string; text: string; classId: string }[] = [];
  for (const [cid, patches] of moves) {
    const sheet = sheetOf(db, e.id, cid);
    if (sheet?.status === 'sent' && input.fromDate < x.today) throw fail(409, 'PAPER_OVER', DS_TEXTS.paperOver);
    const after = papersOfClass(e, cid).map((p) => (patches.has(p.id) ? { ...p, date: input.toDate } : p));
    for (const r of failedRows(db, e, after, x.today, !!sheet?.allowTwo)) bad.push({ ...r, classId: cid });
  }
  if (bad.length > 0) throw fail(400, 'CHECKS_FAILED', DS_TEXTS.checksFailed, undefined, { rows: bad });
  let papers = 0;
  let families = 0;
  for (const [cid, patches] of moves) {
    papers += patches.size;
    const r = commitClass(x, e, cid, patches, input.reason ? { reason: input.reason } : {});
    families += r.told?.families ?? 0;
  }
  audit(x, 'exam_datesheet_postponed', `${e.name}: papers of ${input.fromDate} moved to ${input.toDate}, ${moves.size} classes`);
  return { message: `Moved ${papers} ${papers === 1 ? 'paper' : 'papers'} of ${shortDate(input.fromDate)} to ${shortDate(input.toDate)}.`, papers, classes: moves.size, families };
}

/* ---------- syllabus of a paper (R20) ---------- */

function paperOf(x: ExamX, examId: string | undefined, paperId: string | undefined): { e: ExamRecord; p: ExamPaperRecord } {
  const e = examOrThrow(x, examId);
  const p = e.papers.find((v) => v.id === paperId && visibleClassIds(x, e).includes(v.classId));
  if (!p) throw fail(404, 'NOT_FOUND', 'This paper was not found.');
  return { e, p };
}

function chaptersChecked(x: ExamX, e: ExamRecord, p: ExamPaperRecord, input: PaperSyllabusInputDto): { chapters: { id: string; name: string }[]; text: string } {
  const text = typeof input?.text === 'string' ? input.text.trim() : '';
  if (text.length > SYLLABUS_TEXT_MAX) throw invalid('text', `Write up to ${SYLLABUS_TEXT_MAX} characters.`);
  const ids = Array.isArray(input?.chapterIds) ? [...new Set(input.chapterIds.filter((v): v is string => typeof v === 'string'))] : [];
  if (ids.length > SYLLABUS_CHAPTERS_MAX) throw invalid('chapterIds', `Choose up to ${SYLLABUS_CHAPTERS_MAX} chapters.`);
  const syl = syllabusOfPaper(x.db, e, p);
  const chapters = ids.map((cid) => syl?.units.flatMap((u) => u.chapters).find((c) => c.id === cid && c.status === 'active'));
  if (chapters.some((c) => !c)) throw invalid('chapterIds', 'Choose chapters of the published syllabus.');
  return { chapters: (chapters as NonNullable<(typeof chapters)[number]>[]).map((c) => ({ id: c.id, name: c.name })), text };
}

function setSyllabus(x: ExamX, e: ExamRecord, p: ExamPaperRecord, s: { chapters: { id: string; name: string }[]; text: string }, reason?: string): string {
  const sheet = sheetOf(x.db, e.id, p.classId);
  if (sheet?.status === 'sent') {
    if (p.date && p.date < x.today) throw fail(409, 'PAPER_OVER', DS_TEXTS.paperOver);
    const r = commitClass(x, e, p.classId, new Map([[p.id, { syllabus: s }]]), reason ? { reason } : {});
    return r.changes > 0 ? `Syllabus saved. ${r.told?.families ?? 0} families told.` : 'Nothing changed.';
  }
  applyPatch(p, { syllabus: s });
  e.updatedAt = x.now;
  e.updatedBy = x.person.id;
  audit(x, 'exam_syllabus_saved', `${e.name} ${subjectNameOf(x.db, p.subjectId)}: ${s.chapters.length} chapters`);
  return 'Syllabus saved.';
}

export function savePaperSyllabus(x: ExamX, examId: string | undefined, paperId: string | undefined, input: PaperSyllabusInputDto): PaperSyllabusResultDto {
  needNoLock(x);
  const { e, p } = paperOf(x, examId, paperId);
  needGroupWrite(x, e.groupId);
  const y = yearOfExam(x.db, e);
  if (y) needYearOpen(y);
  return { message: setSyllabus(x, e, p, chaptersChecked(x, e, p, input)) };
}

export function suggestSyllabus(x: ExamX, examId: string | undefined, paperId: string | undefined, input: PaperSyllabusInputDto): PaperSyllabusResultDto {
  needNoLock(x);
  const { e, p } = paperOf(x, examId, paperId);
  const y = yearOfExam(x.db, e);
  if (y) needYearOpen(y);
  const teaches = x.acc.kind === 'teacher' && !!x.acc.staffId && allottedStaff(x.db, e, p, x.today).includes(x.acc.staffId);
  if (!teaches) throw forbidden('NOT_ALLOTTED', DS_TEXTS.teacherOnly);
  const s = chaptersChecked(x, e, p, input);
  if (s.chapters.length === 0 && !s.text) throw invalid('text', 'Choose a chapter or write a few words.');
  p.suggested = { by: x.person.id, byName: x.person.name, at: x.now, chapters: s.chapters, text: s.text };
  audit(x, 'exam_syllabus_suggested', `${e.name} ${subjectNameOf(x.db, p.subjectId)} by ${x.person.name}`);
  const cls = classById(x.db, p.classId);
  tellExamCell(x, e.groupId, `${x.person.name} suggested a syllabus for ${subjectNameOf(x.db, p.subjectId)}${cls ? `, ${classLabel(cls, classesOfYear(x.db, e.schoolId, e.yearId))}` : ''}.`);
  return { message: 'Suggestion sent to the exam cell.' };
}

export function acceptSyllabus(x: ExamX, examId: string | undefined, paperId: string | undefined): PaperSyllabusResultDto {
  needNoLock(x);
  const { e, p } = paperOf(x, examId, paperId);
  needGroupWrite(x, e.groupId);
  const y = yearOfExam(x.db, e);
  if (y) needYearOpen(y);
  if (!p.suggested) throw fail(409, 'NO_SUGGESTION', 'There is no suggestion to accept.');
  return { message: setSyllabus(x, e, p, { chapters: p.suggested.chapters, text: p.suggested.text }) };
}

