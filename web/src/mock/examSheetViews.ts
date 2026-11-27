import type {
  DateSheetChangeDto,
  DateSheetClassDto,
  DateSheetDto,
  DatePaperRowDto,
  DateSheetExportInputDto,
  PaperSyllabusDto,
  SyllabusChapterRefDto,
} from '@/api/dto/examSheet';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { streamLabel } from '@/domain/boardPack';
import { EXAM_TYPE_HAS_DATES, EXAM_TEXTS } from '@/domain/exams';
import {
  CHANGED_TAG_DAYS,
  CHANGES_CSV_HEADER,
  changePhrase,
  csvOf,
  DATESHEET_CSV_HEADER,
  daysToFirst,
  dayShort,
  DS_TEXTS,
  PAPER_ROOM_MAX,
  rowCheck,
  SHORT_NOTICE_REASON_MAX,
  SYLLABUS_TEXT_MAX,
  syllabusText,
} from '@/domain/examSchedule';
import { shortDate } from '@/domain/calendar';
import { classIndex } from '@/domain/school';
import type { ClassRecord, ExamChangeRecord, ExamPaperRecord, ExamRecord, MockDb, SyllabusChapterRecord, SyllabusRecord } from './db';
import { inScope, readsAll } from './examAccess';
import { classLabel, classesOfYear, examStatus, settingsOf, writeBlock, type ExamX } from './examCore';
import {
  allottedStaff,
  byDate,
  classChecks,
  classById,
  firstLast,
  papersOfClass,
  sheetOf,
  subjectNameOf,
  teacherTextOf,
  yearOfExam,
} from './examSheetCore';
import { examOrThrow, visibleClassIds } from './examViews';
import { notFound } from './http';
import { logEvent } from './services';
import { dayOf } from './examCore';

/** The answers of the date sheet (a7), the syllabus picker (a9) and the CSV lists. */

export const fmtAt = (at: number): string => shortDate(dayOf(at));
const fail404 = (): never => {
  throw notFound('This class was not found in the exam.');
};

/* ---------- access ---------- */

export interface SheetAccess {
  edit: boolean;
  reason: string | null;
}

/** May the caller change the date sheet of this class, and if not, why (EX3, R1). */
export function sheetAccess(x: ExamX, e: ExamRecord): SheetAccess {
  const y = yearOfExam(x.db, e);
  const block = writeBlock(x, y);
  if (block) return { edit: false, reason: block };
  if (!inScope(x.acc, e.groupId)) return { edit: false, reason: EXAM_TEXTS.outOfScope };
  return { edit: true, reason: null };
}

export const examHasSheet = (e: ExamRecord): boolean => EXAM_TYPE_HAS_DATES[e.type];

/* ---------- changes ---------- */

export const changeDto = (c: ExamChangeRecord): DateSheetChangeDto => ({
  id: c.id,
  at: c.at,
  by: c.by,
  subjectName: c.subject,
  field: c.field,
  text: changePhrase({ subject: c.subject, field: c.field, old: c.old, new: c.new }),
  old: c.old,
  new: c.new,
  version: c.version,
  families: c.families,
  urgent: c.urgent,
  ticketVersion: c.ticketVersion,
  reason: c.reason ?? null,
});

/** The "Changed" tag of a paper for 14 days after a change (R25). */
export function changedTagOf(db: MockDb, paperId: string, now: number): string | null {
  const c = [...db.examChanges].reverse().find((v) => v.paperId === paperId && now - v.at < CHANGED_TAG_DAYS * 86_400_000 && v.field !== 'removed');
  if (!c) return null;
  if (c.field === 'date' && c.old) return `Moved from ${shortDate(c.old)}`;
  if (c.field === 'start' || c.field === 'end' || c.field === 'reporting') return 'Time changed';
  if (c.field === 'room') return 'Room changed';
  if (c.field === 'syllabus') return 'Syllabus changed';
  return 'Added';
}

/* ---------- the date sheet ---------- */

const orderedClasses = (db: MockDb, ids: readonly string[]): ClassRecord[] =>
  ids.map((id) => classById(db, id)).filter((c): c is ClassRecord => !!c).sort((a, b) => classIndex(a.key) - classIndex(b.key));

export function classSummaries(x: ExamX, e: ExamRecord, ids: readonly string[]): DateSheetClassDto[] {
  const all = classesOfYear(x.db, e.schoolId, e.yearId);
  return orderedClasses(x.db, ids).map((c) => {
    const papers = papersOfClass(e, c.id);
    const s = sheetOf(x.db, e.id, c.id);
    const checks = examHasSheet(e) ? classChecks(x.db, e, papers, x.today, !!s?.allowTwo) : {};
    return {
      classId: c.id,
      label: classLabel(c, all),
      papers: papers.length,
      dated: papers.filter((p) => !!p.date).length,
      status: s ? s.status : 'none',
      version: s?.version ?? 0,
      failed: papers.filter((p) => (checks[p.id] ?? []).some((k) => k.state === 'fail')).length,
      inScope: inScope(x.acc, e.groupId),
    };
  });
}

export function paperRowDto(x: ExamX, e: ExamRecord, p: ExamPaperRecord, checks: ReturnType<typeof classChecks>, canEdit: boolean): DatePaperRowDto {
  const { db } = x;
  const subject = db.subjects.find((s) => s.id === p.subjectId);
  const cls = classById(db, p.classId);
  const allotted = allottedStaff(db, e, p, x.today);
  const list = checks[p.id] ?? [];
  const syl = p.syllabus ?? { chapters: [], text: '' };
  return {
    paperId: p.id,
    subjectId: p.subjectId,
    subjectName: subject?.name ?? p.subjectId,
    subjectType: subject?.type ?? 'scholastic',
    stream: p.stream,
    streamName: p.stream && cls ? streamLabel(cls.board, p.stream) || p.stream : null,
    date: p.date ?? null,
    day: p.date ? dayShort(p.date) : null,
    start: p.start ?? null,
    end: p.end ?? null,
    reporting: p.reporting ?? null,
    room: p.room ?? '',
    max: p.max,
    teacherText: teacherTextOf(db, allotted),
    syllabusChapters: syl.chapters.map((c) => ({ id: c.id, name: c.name })),
    syllabusFreeText: syl.text,
    syllabusText: syllabusText(syl),
    suggestion: p.suggested ? { by: p.suggested.byName, at: p.suggested.at, chapters: p.suggested.chapters, text: p.suggested.text } : null,
    checks: list,
    check: rowCheck(list),
    changedTag: changedTagOf(db, p.id, x.now),
    canSuggest: canEdit || (x.acc.kind === 'teacher' && !!x.acc.staffId && allotted.includes(x.acc.staffId)),
  };
}

export function dateSheetDto(x: ExamX, examId: string | undefined, classIdQ: string | undefined): DateSheetDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  const y = yearOfExam(db, e);
  const ids = visibleClassIds(x, e);
  const classes = classSummaries(x, e, ids);
  const pick = classIdQ ? classes.find((c) => c.classId === classIdQ) : classes[0];
  if (!pick || !y) return fail404();
  const settings = settingsOf(db, x.school.id);
  const acc = sheetAccess(x, e);
  const hasSheet = examHasSheet(e);
  const sheet = sheetOf(db, e.id, pick.classId);
  const papers = papersOfClass(e, pick.classId);
  const checks = hasSheet ? classChecks(db, e, papers, x.today, !!sheet?.allowTwo) : {};
  const edit = acc.edit && hasSheet;
  const lastDated = firstLast(e, pick.classId);
  const days = lastDated ? daysToFirst(x.today, lastDated.first) : null;
  const status = sheet?.status ?? 'none';
  const sent = status === 'sent';
  const yearCurrent = y.status === 'current';
  let sendReason: string | null = null;
  if (sent) sendReason = DS_TEXTS.alreadySent;
  else if (!yearCurrent) sendReason = DS_TEXTS.yearNotCurrent;
  else if (!lastDated) sendReason = DS_TEXTS.noDatesToSend;
  const cellOrOffice = x.acc.kind !== 'teacher' && x.acc.kind !== 'trustee';
  const changes = db.examChanges.filter((c) => c.examId === e.id && c.classId === pick.classId).sort((a, b) => b.at - a.at || b.version - a.version).map(changeDto);
  return {
    exam: { id: e.id, name: e.name, type: e.type, termName: y.terms.find((t) => t.id === e.termId)?.name ?? '', from: e.from, to: e.to, status: examStatus(e), yearId: y.id, yearName: y.name },
    classes,
    classId: pick.classId,
    classLabel: pick.label,
    publication: {
      status,
      version: sheet?.version ?? 0,
      sentBy: sheet?.sentBy ?? null,
      sentAt: sheet?.sentAt ?? null,
      families: sheet?.families ?? null,
      students: sheet?.students ?? null,
      shortNoticeReason: sheet?.shortNoticeReason ?? null,
      allowTwo: !!sheet?.allowTwo,
      sentLine: sheet?.sentAt ? DS_TEXTS.sentLine(fmtAt(sheet.sentAt), sheet.sentBy ?? '') : null,
    },
    rows: hasSheet ? papers.map((p) => paperRowDto(x, e, p, checks, edit)) : [],
    changes,
    banner: hasSheet && !sent ? DS_TEXTS.draftBanner(days) : null,
    daysToFirst: days,
    settings: { reportingMinutes: settings.reportingMinutes, noticeDays: settings.noticeDays, noticeMode: settings.noticeMode },
    noSheetText: hasSheet ? null : DS_TEXTS.internalNoSheet,
    can: {
      edit,
      suggest: edit,
      send: edit && !sendReason,
      postpone: edit,
      editSyllabus: edit,
      tickets: hasSheet && cellOrOffice && sent,
      exportList: readsAll(x.acc),
    },
    readOnlyReason: hasSheet ? acc.reason : null,
    sendReason: edit ? sendReason : null,
    limits: { roomMax: PAPER_ROOM_MAX, syllabusTextMax: SYLLABUS_TEXT_MAX, reasonMax: SHORT_NOTICE_REASON_MAX },
  };
}

/* ---------- 14c syllabus ---------- */

export function syllabusOfPaper(db: MockDb, e: ExamRecord, p: ExamPaperRecord): SyllabusRecord | undefined {
  return db.syllabi.find((s) => s.yearId === e.yearId && s.classId === p.classId && s.subjectId === p.subjectId && s.stream === p.stream && s.status === 'published');
}

const activeChapters = (s: SyllabusRecord): { unit: string; ch: SyllabusChapterRecord }[] => s.units.flatMap((u) => u.chapters.filter((c) => c.status === 'active').map((ch) => ({ unit: u.name, ch })));

/** Chapters taught in at least one division of the class (the 14c ticks). */
export const taughtChapterIds = (db: MockDb, s: SyllabusRecord): Set<string> => new Set(db.topicProgress.filter((t) => t.syllabusId === s.id).map((t) => t.chapterId));

/** "Covered so far" for the family when no syllabus was saved: the chapters taught up to today (R20, from the 14c ticks, read only). */
export function coveredChapters(db: MockDb, e: ExamRecord, p: ExamPaperRecord): string {
  const s = syllabusOfPaper(db, e, p);
  if (!s) return '';
  const done = taughtChapterIds(db, s);
  return activeChapters(s).filter((c) => done.has(c.ch.id)).map((c) => c.ch.name).join(', ');
}

export function paperSyllabusDto(x: ExamX, examId: string | undefined, paperId: string | undefined): PaperSyllabusDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  const p = e.papers.find((v) => v.id === paperId && visibleClassIds(x, e).includes(v.classId));
  if (!p) throw notFound('This paper was not found.');
  const all = classesOfYear(db, e.schoolId, e.yearId);
  const cls = all.find((c) => c.id === p.classId);
  const acc = sheetAccess(x, e);
  const s = syllabusOfPaper(db, e, p);
  const taught = s ? taughtChapterIds(db, s) : new Set<string>();
  const chapters = s ? activeChapters(s).map((c) => ({ id: c.ch.id, name: c.ch.name, unit: c.unit, taught: taught.has(c.ch.id) })) : [];
  chapters.sort((a, b) => Number(b.taught) - Number(a.taught));
  const teaches = x.acc.kind === 'teacher' && !!x.acc.staffId && allottedStaff(db, e, p, x.today).includes(x.acc.staffId);
  const canSuggest = acc.edit || teaches;
  return {
    paperId: p.id,
    subjectName: subjectNameOf(db, p.subjectId),
    classLabel: cls ? classLabel(cls, all) : '',
    hasSyllabus: !!s,
    chapters,
    selected: (p.syllabus?.chapters ?? []).map((c) => c.id),
    text: p.syllabus?.text ?? '',
    suggestion: p.suggested ? { by: p.suggested.byName, at: p.suggested.at, chapters: p.suggested.chapters as SyllabusChapterRefDto[], text: p.suggested.text } : null,
    can: { edit: acc.edit, suggest: canSuggest && !acc.edit, accept: acc.edit && !!p.suggested },
    readOnlyReason: acc.edit ? null : canSuggest ? null : acc.reason ?? DS_TEXTS.teacherOnly,
    textMax: SYLLABUS_TEXT_MAX,
  };
}

/* ---------- CSV ---------- */

export function exportSheet(x: ExamX, examId: string | undefined, input: DateSheetExportInputDto): ExportResultDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  if (!readsAll(x.acc)) throw notFound('This exam was not found.');
  const ids = visibleClassIds(x, e).filter((c) => !input?.classId || c === input.classId);
  const all = classesOfYear(db, e.schoolId, e.yearId);
  const label = (cid: string): string => {
    const c = all.find((v) => v.id === cid);
    return c ? classLabel(c, all) : '';
  };
  let csv: string;
  let name: string;
  let count: number;
  if (input?.kind === 'changes') {
    const rows = db.examChanges.filter((c) => c.examId === e.id && ids.includes(c.classId)).sort((a, b) => a.at - b.at).map((c) => [label(c.classId), c.subject, c.field, c.old, c.new, c.by, new Date(c.at).toISOString(), c.families, c.urgent ? 'Yes' : 'No', c.version, c.reason ?? '']);
    csv = csvOf(CHANGES_CSV_HEADER, rows);
    name = `${e.name}-changes-sent.csv`;
    count = rows.length;
  } else {
    const rows = orderedClasses(db, ids).flatMap((c) => {
      const papers = papersOfClass(e, c.id).sort(byDate);
      const checks = classChecks(db, e, papers, x.today, !!sheetOf(db, e.id, c.id)?.allowTwo);
      return papers.map((p) => [label(c.id), subjectNameOf(db, p.subjectId), p.date ?? '', p.date ? dayShort(p.date) : '', p.start ?? '', p.end ?? '', p.reporting ?? '', p.room ?? '', syllabusText(p.syllabus), rowCheck(checks[p.id] ?? []).text]);
    });
    csv = csvOf(DATESHEET_CSV_HEADER, rows);
    name = `${e.name}-date-sheet.csv`;
    count = rows.length;
  }
  logEvent('exam_datesheet_exported', `${e.name}, ${input?.kind ?? 'datesheet'}, ${count} rows by ${x.person.name}`, x.person.id);
  return { fileName: name.replace(/\s+/g, '-'), csv, message: `Exported ${count} ${count === 1 ? 'row' : 'rows'}.` };
}

