import type {
  ExamClassPapersDto,
  ExamDto,
  ExamGroupOptionDto,
  ExamListDto,
  ExamListItemDto,
  ExamListQuery,
  ExamOptionsDto,
  ExamPaperRowDto,
  ExamStripStepDto,
} from '@/api/dto/exams';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { chatCsv } from '@/domain/chat';
import {
  COMPONENTS_PER_PAPER_MAX,
  COMPONENT_NAME_MAX,
  EXAM_MAX_MARKS_MAX,
  EXAM_MAX_MARKS_MIN,
  EXAM_NAME_MAX,
  EXAM_REOPEN_REASON_MAX,
  EXAM_REOPEN_REASON_MIN,
  EXAM_STATUSES,
  EXAM_STATUS_LABELS,
  EXAM_TEXTS,
  EXAM_TYPE_LABELS,
  type ExamStatus,
} from '@/domain/exams';
import { streamLabel } from '@/domain/boardPack';
import { classIndex } from '@/domain/school';
import { marksCountsFor } from './marksCore';
import { logEvent } from './services';
import type { ClassRecord, ExamPaperRecord, ExamRecord, MockDb } from './db';
import { classTag, inScope, readsAll } from './examAccess';
import {
  classDtos,
  classLabel,
  classesOfYear,
  examClassText,
  examSetupReady,
  examStatus,
  datedPapers,
  groupById,
  groupClassText,
  groupReadiness,
  groupsOf,
  invalid,
  keysText,
  setupLocked,
  termDto,
  writeBlock,
  yearChoices,
  yearDto,
  yearOrThrow,
  type ExamX,
} from './examCore';
import { countsInTerm, formulaTextsOfExam, linesNamingExam } from './examFormulaService';
import { yearEditable } from './calendarCore';
import { notFound } from './http';

/**
 * The answers of exam setup: the list (a1), one exam with its papers (a2) and the CSV. Counts-in-term text and formula sentences come from
 * examFormulaService. A teacher gets only the exams that have a class the teacher teaches, cut to those classes (EX2).
 */

const TERM_ORDER = (db: MockDb, e: ExamRecord): number => db.academicYears.find((y) => y.id === e.yearId)?.terms.findIndex((t) => t.id === e.termId) ?? 0;

/** The classes of the exam the caller may see (a teacher: the classes taught). */
export function visibleClassIds(x: ExamX, e: ExamRecord): string[] {
  if (readsAll(x.acc)) return e.classIds;
  const taught = x.acc.taught ?? new Set<string>();
  return e.classIds.filter((cid) => {
    const c = x.db.classes.find((v) => v.id === cid);
    return !!c && taught.has(classTag(c.board, c.key));
  });
}

export const visibleExams = (x: ExamX, yearId: string): ExamRecord[] =>
  x.db.exams.filter((e) => e.schoolId === x.school.id && e.yearId === yearId).filter((e) => visibleClassIds(x, e).length > 0);

/** Can the exam be deleted, and if not, why (EX12). */
export function deleteState(x: ExamX, e: ExamRecord): { ok: boolean; reason: string | null } {
  if (e.stage || datedPapers(e) > 0) return { ok: false, reason: EXAM_TEXTS.notDeletable };
  if (linesNamingExam(x.db, e).length > 0) return { ok: false, reason: EXAM_TEXTS.examInFormula };
  return { ok: true, reason: null };
}

function rowAccess(x: ExamX, e: ExamRecord): { edit: boolean; reason: string | null } {
  const y = x.db.academicYears.find((v) => v.id === e.yearId);
  const block = writeBlock(x, y);
  if (block) return { edit: false, reason: block };
  if (!inScope(x.acc, e.groupId)) return { edit: false, reason: EXAM_TEXTS.outOfScope };
  if (setupLocked(e)) return { edit: false, reason: EXAM_TEXTS.setupLocked };
  return { edit: true, reason: null };
}

const canReopen = (x: ExamX, e: ExamRecord): boolean => x.acc.principal && !x.lock && !!e.stage && !e.reopen && yearEditable(x.db.academicYears.find((v) => v.id === e.yearId) ?? ({ status: 'current' } as never));

function itemDto(x: ExamX, e: ExamRecord): ExamListItemDto {
  const { db } = x;
  const y = db.academicYears.find((v) => v.id === e.yearId);
  const visible = new Set(visibleClassIds(x, e));
  const allClasses = classesOfYear(db, e.schoolId, e.yearId);
  const classes = e.classIds
    .filter((id) => visible.has(id))
    .map((id) => allClasses.find((c) => c.id === id))
    .filter((c): c is ClassRecord => !!c)
    .sort((a, b) => classIndex(a.key) - classIndex(b.key))
    .map((c) => ({ id: c.id, label: classLabel(c, allClasses) }));
  const papers = e.papers.filter((p) => visible.has(p.classId));
  const access = rowAccess(x, e);
  const del = deleteState(x, e);
  const g = groupById(db, e.schoolId, e.groupId);
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    termId: e.termId,
    termName: y?.terms.find((t) => t.id === e.termId)?.name ?? '',
    groupId: e.groupId,
    groupName: g?.name ?? '',
    classes,
    classText: readsAll(x.acc) ? examClassText(db, e) : keysText(classes.map((c) => allClasses.find((v) => v.id === c.id)?.key).filter((k): k is NonNullable<typeof k> => !!k)),
    from: e.from,
    to: e.to,
    defaultMax: e.defaultMax,
    countsInTerm: countsInTerm(db, e),
    papers: papers.length,
    datedPapers: papers.filter((p) => !!p.date).length,
    marksEntered: marksCountsFor(db, e.id),
    results: null,
    status: examStatus(e),
    reopened: !!e.reopen,
    source: { kind: e.source.kind, text: e.source.text },
    setupReady: examSetupReady(db, e),
    can: { edit: access.edit, delete: del.ok && !rowAccess(x, e).reason, reopen: canReopen(x, e) },
    readOnlyReason: access.reason,
  };
}

export function optionsDto(x: ExamX, yearId: string): ExamOptionsDto {
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, yearId);
  const classes = classDtos(db, school.id, y.id, x.acc);
  const groups: ExamGroupOptionDto[] = groupsOf(db, school.id).map((g) => ({ id: g.id, name: g.name, board: g.board, noFormalExams: g.noFormalExams, classText: groupClassText(db, g), classes: classes.filter((c) => c.groupId === g.id) }));
  return { terms: y.terms.map(termDto), groups };
}

/** Exams with dated papers and how many of them have every class Sent (Flow 15a-2). */
function sheetsSent(db: ExamX['db'], items: readonly ExamListItemDto[]): { sent: number; withPapers: number } {
  const dated = items.filter((i) => i.datedPapers > 0);
  const sent = dated.filter((i) => {
    const rows = db.examDateSheets.filter((r) => r.examId === i.id);
    return rows.length > 0 && rows.every((r) => r.status === 'sent');
  });
  return { sent: sent.length, withPapers: dated.length };
}

function stripOf(items: readonly ExamListItemDto[], sheets: { sent: number; withPapers: number }): ExamStripStepDto[] {
  const ready = items.filter((i) => i.setupReady.ok).length;
  const later = 'Comes in a later part';
  return [
    { key: 'setup', label: 'Set up', state: items.length > 0 && ready === items.length ? 'done' : 'current', text: items.length ? `${ready} of ${items.length} exams set up` : null },
    { key: 'datesheet', label: 'Send date sheet', state: sheets.withPapers > 0 && sheets.sent === sheets.withPapers ? 'done' : ready > 0 ? 'current' : 'todo', text: items.length ? `${sheets.sent} of ${sheets.withPapers} exams with a date sheet sent` : null },
    { key: 'marks', label: 'Enter marks', state: 'todo', text: later },
    { key: 'lock', label: 'Lock', state: 'todo', text: later },
    { key: 'results', label: 'Publish results', state: 'todo', text: later },
    { key: 'report_cards', label: 'Report cards', state: 'todo', text: later },
  ];
}

export function listDto(x: ExamX, q: ExamListQuery): ExamListDto {
  const { db, school } = x;
  if (q.status !== undefined && !EXAM_STATUSES.includes(q.status)) throw invalid('status', 'Choose a status from the list.');
  const y = yearOrThrow(db, school.id, q.yearId);
  const all = visibleExams(x, y.id).map((e) => itemDto(x, e));
  const text = (q.q ?? '').trim().toLowerCase();
  const items = all
    .filter((i) => (!q.termId || i.termId === q.termId) && (!q.groupId || i.groupId === q.groupId) && (!q.status || i.status === q.status) && (!text || i.name.toLowerCase().includes(text)))
    .sort((a, b) => {
      const ea = db.exams.find((e) => e.id === a.id) as ExamRecord;
      const eb = db.exams.find((e) => e.id === b.id) as ExamRecord;
      return TERM_ORDER(db, ea) - TERM_ORDER(db, eb) || (a.from ?? '9999').localeCompare(b.from ?? '9999') || a.name.localeCompare(b.name);
    });
  const count = (s: ExamStatus): number => all.filter((i) => i.status === s).length;
  const block = writeBlock(x, y);
  const withExams = new Set(all.map((i) => i.groupId));
  const notReady = x.acc.viewSetup
    ? groupsOf(db, school.id)
        .filter((g) => !g.noFormalExams && withExams.has(g.id))
        .flatMap((g) => {
          const r = groupReadiness(db, school, g, y);
          return r.text ? [{ groupId: g.id, groupName: g.name, text: `${g.name}: ${r.text.charAt(0).toLowerCase()}${r.text.slice(1)}` }] : [];
        })
    : [];
  return {
    year: yearDto(y),
    years: yearChoices(db, school.id),
    items,
    total: items.length,
    tiles: { total: all.length, planned: count('planned'), scheduled: count('scheduled'), marksEntry: count('marks_entry'), locked: count('locked'), published: count('published') },
    options: optionsDto(x, y.id),
    strip: stripOf(all, sheetsSent(db, all)),
    notReady,
    can: { add: !block, usePack: !block, copyYear: !block, viewSetup: x.acc.viewSetup, exportList: readsAll(x.acc) },
    readOnlyReason: block,
  };
}

/* ---------- one exam (a2) ---------- */

function teacherText(x: ExamX, e: ExamRecord, classId: string, stream: string, subjectId: string): string {
  const { db } = x;
  const y = db.academicYears.find((v) => v.id === e.yearId);
  const divisions = new Set(db.divisions.filter((d) => d.classId === classId && (stream === '' || !d.stream || d.stream === stream)).map((d) => d.id));
  const names: string[] = [];
  for (const a of db.subjectAllocations) {
    if (a.yearId !== e.yearId || a.subjectId !== subjectId || !divisions.has(a.divisionId)) continue;
    const live = y?.status === 'current' ? a.from <= x.today && (!a.to || a.to > x.today) : !a.to;
    if (!live) continue;
    const st = db.staff.find((s) => s.id === a.staffId);
    const name = st && db.people.find((p) => p.id === st.personId)?.name;
    if (name && !names.includes(name)) names.push(name);
  }
  if (names.length === 0) return 'No teacher allotted';
  return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

function paperRow(x: ExamX, e: ExamRecord, cls: ClassRecord, stream: string, subjectId: string, paper: ExamPaperRecord | undefined): ExamPaperRowDto {
  const { db } = x;
  const subject = db.subjects.find((s) => s.id === subjectId);
  const type = subject?.type ?? 'scholastic';
  const components = (paper?.components ?? []).slice().sort((a, b) => a.order - b.order).map((c) => ({ id: c.id, name: c.name, max: c.max, order: c.order, enteredBy: c.enteredBy }));
  const sum = components.reduce((s, c) => s + c.max, 0);
  const max = paper?.max ?? e.defaultMax;
  return {
    key: `${cls.id}:${stream}:${subjectId}`,
    id: paper?.id ?? null,
    classId: cls.id,
    stream,
    streamName: stream ? streamLabel(cls.board, stream) || stream : null,
    subjectId,
    subjectName: subject?.name ?? subjectId,
    subjectType: type,
    inExam: !!paper,
    kind: paper ? 'marks' : type === 'co_scholastic' ? 'grade_only' : 'marks',
    alsoMarks: !!paper?.alsoMarks,
    max,
    countsInTerm: paper?.countsInTerm ?? true,
    components,
    componentSum: sum,
    difference: components.length ? max - sum : 0,
    teacherText: teacherText(x, e, cls.id, stream, subjectId),
    note: paper ? null : type === 'co_scholastic' ? 'Graded A to C on the report card' : 'Not in this exam',
  };
}

function classPapers(x: ExamX, e: ExamRecord): ExamClassPapersDto[] {
  const { db } = x;
  const all = classesOfYear(db, e.schoolId, e.yearId);
  const visible = new Set(visibleClassIds(x, e));
  return e.classIds
    .filter((id) => visible.has(id))
    .map((id) => all.find((c) => c.id === id))
    .filter((c): c is ClassRecord => !!c)
    .sort((a, b) => classIndex(a.key) - classIndex(b.key))
    .map((cls) => {
      const g = groupById(db, e.schoolId, e.groupId);
      const rows: ExamPaperRowDto[] = [];
      const seen = new Set<string>();
      for (const cs of db.classSubjects.filter((c) => c.yearId === e.yearId && c.classId === cls.id)) {
        const paper = e.papers.find((p) => p.classId === cls.id && p.stream === cs.stream && p.subjectId === cs.subjectId);
        seen.add(`${cs.stream}:${cs.subjectId}`);
        rows.push(paperRow(x, e, cls, cs.stream, cs.subjectId, paper));
      }
      for (const p of e.papers.filter((v) => v.classId === cls.id && !seen.has(`${v.stream}:${v.subjectId}`))) rows.push(paperRow(x, e, cls, p.stream, p.subjectId, p));
      return { classId: cls.id, classLabel: classLabel(cls, all), inScope: !!g && inScope(x.acc, g.id), rows };
    });
}

export function examDto(x: ExamX, e: ExamRecord): ExamDto {
  const base = itemDto(x, e);
  const { can: _can, readOnlyReason: _reason, ...rest } = base;
  const y = x.db.academicYears.find((v) => v.id === e.yearId);
  const block = writeBlock(x, y) ?? (inScope(x.acc, e.groupId) ? null : EXAM_TEXTS.outOfScope);
  const locked = setupLocked(e);
  const del = deleteState(x, e);
  const by = e.reopen && x.db.people.find((p) => p.id === e.reopen?.by)?.name;
  return {
    ...rest,
    yearId: e.yearId,
    setupLocked: locked,
    lockText: locked ? EXAM_TEXTS.setupLocked : null,
    reopen: e.reopen ? { by: by || e.reopen.by, at: e.reopen.at, reason: e.reopen.reason } : null,
    classPapers: classPapers(x, e),
    formulaText: formulaTextsOf(x, e),
    options: optionsDto(x, e.yearId),
    limits: {
      nameMax: EXAM_NAME_MAX,
      maxMarksMin: EXAM_MAX_MARKS_MIN,
      maxMarksMax: EXAM_MAX_MARKS_MAX,
      componentNameMax: COMPONENT_NAME_MAX,
      componentsPerPaperMax: COMPONENTS_PER_PAPER_MAX,
      reopenReasonMin: EXAM_REOPEN_REASON_MIN,
      reopenReasonMax: EXAM_REOPEN_REASON_MAX,
    },
    createdBy: x.db.people.find((p) => p.id === e.createdBy)?.name ?? '',
    createdAt: e.createdAt,
    can: { edit: !block, editPapers: !block && !locked, delete: !block && del.ok, reopen: canReopen(x, e) },
    readOnlyReason: block,
    deleteReason: block ? block : del.reason,
  };
}

const formulaTextsOf = (x: ExamX, e: ExamRecord): string[] => formulaTextsOfExam(x.db, e);

export function examOrThrow(x: ExamX, examId: string | undefined): ExamRecord {
  const e = x.db.exams.find((v) => v.id === examId && v.schoolId === x.school.id);
  if (!e || visibleClassIds(x, e).length === 0) throw notFound('This exam was not found.');
  return e;
}

/* ---------- CSV ---------- */

export function exportList(x: ExamX, yearId: string | undefined): ExportResultDto {
  const y = yearOrThrow(x.db, x.school.id, yearId);
  const rows = visibleExams(x, y.id)
    .map((e) => itemDto(x, e))
    .sort((a, b) => a.termName.localeCompare(b.termName) || a.name.localeCompare(b.name))
    .map((i) => [i.name, EXAM_TYPE_LABELS[i.type], i.termName, i.groupName, i.classText, i.from ?? '', i.to ?? '', String(i.defaultMax), i.countsInTerm, EXAM_STATUS_LABELS[i.status]]);
  logEvent('exam_list_exported', `${rows.length} exams of ${y.name} by ${x.person.name}`, x.person.id);
  return {
    fileName: `exams-${y.name}.csv`,
    csv: chatCsv(['Exam', 'Type', 'Term', 'Group', 'Classes', 'From', 'To', 'Maximum', 'Counts in term as', 'Status'], rows),
    message: `Exam list exported. ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.`,
  };
}

