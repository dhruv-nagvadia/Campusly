import type { MarksRegisterCellDto, MarksRegisterDivisionDto, MarksRegisterDto, MarksRegisterPaperDto, MarksRegisterRowDto, MarksRegisterSummaryDto } from '@/api/dto/marks';
import { gradeFor, roundHalfUp } from '@/domain/examGrading';
import { MARKS_ERRORS, MARKS_TEXTS, shortDayText } from '@/domain/marks';
import { forbidden, notFound } from './http';
import { cellCovers } from './marksAccess';
import {
  classIsLocked,
  classLabelById,
  divisionLabel,
  marksClassIds,
  opensOf,
  rosterIndex,
  studentName,
  subjectNameOf,
  type MarksX,
} from './marksCore';
import { marksSchemeOf } from './examCore';
import { paperGroups, studentPapers, type StudentPaper } from './marksGrace';
import { canSeeExam, examChoice, examChoices, workYearOf, yearEditableFor } from './marksViews';
import type { ExamRecord } from './db';

/**
 * The marks register of one division (Flow 15b-2, b12, M32): one column per paper with components, total, grace and grade, plus the status of the student.
 * Staff with names only; a Trustee and the office get the summary per subject without names. The numbers are the ones moderation and the class view read.
 */

const hasNames = (x: MarksX, divisionId: string): boolean => x.acc.cell || x.acc.ownDivisions.has(divisionId);

/** Divisions of the exam the caller may open in the register. */
export function registerDivisions(x: MarksX, e: ExamRecord): MarksRegisterDivisionDto[] {
  const { db } = x;
  const seeAll = x.acc.cell || x.acc.kind === 'office' || x.acc.kind === 'trustee';
  const out: MarksRegisterDivisionDto[] = [];
  for (const classId of marksClassIds(db, e)) {
    for (const d of db.divisions.filter((v) => v.classId === classId && v.yearId === e.yearId)) {
      if (paperGroups(db, e, d.id).length === 0) continue;
      if (!seeAll && !x.acc.ownDivisions.has(d.id)) continue;
      out.push({ id: d.id, label: divisionLabel(db, d.id), classId });
    }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

function cellOf(sp: StudentPaper | undefined, g: { paper: { id: string }; comps: { id: string }[]; paperMax: number }, scheme: ReturnType<typeof marksSchemeOf>): MarksRegisterCellDto {
  if (!sp || !sp.allSubmitted) return { paperId: g.paper.id, values: g.comps.map(() => null), total: null, max: g.paperMax, percent: null, code: null, grace: 0, graceText: null, grade: null, belowPass: false, corrected: false, leftOut: false, hasAbsent: false };
  const grace = sp.grace?.grace ?? 0;
  const base = sp.total.marks;
  const total = base === null ? null : base + grace;
  const percent = total !== null && sp.total.max > 0 ? roundHalfUp((total / sp.total.max) * 100, 2) : null;
  const grade = scheme && percent !== null ? (gradeFor(scheme.bands, roundHalfUp(percent, 0))?.label ?? null) : null;
  const passPercent = scheme?.passMark ?? null;
  return {
    paperId: g.paper.id,
    values: sp.values,
    total,
    max: sp.total.max,
    percent,
    code: sp.code,
    grace,
    graceText: grace > 0 ? MARKS_TEXTS.graceMarks(grace) : null,
    grade,
    belowPass: passPercent !== null && percent !== null && percent < passPercent,
    corrected: sp.corrected,
    leftOut: sp.total.leftOut,
    hasAbsent: sp.total.hasAbsent,
  };
}

const statusOf = (cells: MarksRegisterCellDto[]): string => {
  const have = cells.filter((c) => c.total !== null || c.code !== null);
  if (have.length === 0) return cells.every((c) => c.values.every((v) => v === null)) ? 'Pending' : 'Left out';
  const below = have.filter((c) => c.belowPass).length;
  const absent = have.filter((c) => c.hasAbsent).length;
  if (below > 0) return `${below} below pass`;
  if (absent > 0) return `AB in ${absent} ${absent === 1 ? 'paper' : 'papers'}`;
  return have.every((c) => c.leftOut) ? 'Left out' : 'Pass';
};

export function registerDto(x: MarksX, q: { examId?: string; divisionId?: string }): MarksRegisterDto {
  const { db } = x;
  if (!x.acc.cell && x.acc.kind !== 'office' && x.acc.kind !== 'trustee' && x.acc.ownDivisions.size === 0) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  const y = workYearOf(x);
  const base = (over: Partial<MarksRegisterDto>): MarksRegisterDto => ({
    exams: [],
    exam: null,
    divisions: [],
    divisionId: null,
    divisionLabel: null,
    locked: false,
    papers: [],
    rows: [],
    summary: [],
    names: false,
    pendingText: null,
    can: { export: false },
    readOnlyReason: null,
    ...over,
  });
  const visible = (e: ExamRecord): boolean => opensOf(db, e.id).length > 0 && (canSeeExam(x, e) || registerDivisions(x, e).length > 0);
  const { exams, choices } = examChoices(x, y, visible);
  // a class teacher sees the exams that have a division of theirs in them (canSeeExam is false for a teacher)
  const own = x.acc.cell || x.acc.kind === 'office' || x.acc.kind === 'trustee' ? null : db.exams.filter((e) => e.schoolId === x.school.id && e.yearId === y.id && opensOf(db, e.id).length > 0 && registerDivisions(x, e).length > 0);
  const list = own ? own : exams;
  const choiceList = own ? own.map((e) => examChoice(x, e)) : choices;
  const e = q.examId ? list.find((v) => v.id === q.examId) : list[0];
  if (q.examId && !e) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
  if (!e) return base({ exams: choiceList });
  const divisions = registerDivisions(x, e);
  const div = q.divisionId ? divisions.find((d) => d.id === q.divisionId) : divisions[0];
  if (q.divisionId && !div) throw notFound(MARKS_ERRORS.NOT_FOUND.message);
  const common = { exams: choiceList, exam: examChoice(x, e), divisions };
  if (!div) return base({ ...common, readOnlyReason: MARKS_TEXTS.registerNotReady });
  const idx = rosterIndex(db, e.yearId);
  const groups = paperGroups(db, e, div.id);
  const bySt = studentPapers(db, e, div.id, idx, x.today, groups);
  const scheme = marksSchemeOf(db, x.school.id, e.yearId, e.groupId);
  const names = hasNames(x, div.id);
  const papers: MarksRegisterPaperDto[] = groups.map((g) => ({
    paperId: g.paper.id,
    subjectId: g.paper.subjectId,
    subjectName: subjectNameOf(db, g.paper.subjectId),
    max: g.paperMax,
    components: g.comps,
    pending: g.sheets.some((s) => !s.submitted),
  }));
  const students = [...bySt.values()].map((list) => (list[0] as StudentPaper).row).sort((a, b) => Number(a.kind === 'leaver') - Number(b.kind === 'leaver') || (a.roll ?? 1e9) - (b.roll ?? 1e9));
  const matrix = students.map((r) => groups.map((g) => cellOf(bySt.get(r.student.id)?.find((v) => v.group.paper.id === g.paper.id), g, scheme)));
  const rows: MarksRegisterRowDto[] = names
    ? students.map((r, i) => ({
        studentId: r.student.id,
        roll: r.roll,
        name: studentName(r.student),
        left: r.kind === 'leaver' && r.leftOn ? { on: r.leftOn, text: MARKS_TEXTS.leftOn(shortDayText(r.leftOn)) } : null,
        cells: matrix[i] as MarksRegisterCellDto[],
        status: statusOf(matrix[i] as MarksRegisterCellDto[]),
      }))
    : [];
  const summary: MarksRegisterSummaryDto[] = groups.map((g, gi) => {
    const counted = students.map((r, i) => ({ r, c: (matrix[i] as MarksRegisterCellDto[])[gi] as MarksRegisterCellDto })).filter((v) => v.r.kind !== 'leaver');
    const totals = counted.map((v) => v.c).filter((c) => c.total !== null);
    const sum = totals.reduce((n, c) => n + (c.total as number), 0);
    const pcts = totals.map((c) => c.percent).filter((p): p is number => p !== null);
    return {
      subjectName: subjectNameOf(db, g.paper.subjectId),
      students: counted.length,
      average: totals.length > 0 ? roundHalfUp(sum / totals.length, 1) : null,
      averagePercent: pcts.length > 0 ? roundHalfUp(pcts.reduce((n, p) => n + p, 0) / pcts.length, 1) : null,
      highest: totals.length > 0 ? Math.max(...totals.map((c) => c.total as number)) : null,
      belowPass: totals.filter((c) => c.belowPass).length,
    };
  });
  const pendingPapers = papers.filter((p) => p.pending).length;
  return base({
    ...common,
    divisionId: div.id,
    divisionLabel: div.label,
    locked: classIsLocked(db, e, div.classId),
    papers,
    rows,
    summary,
    names,
    pendingText: pendingPapers > 0 ? MARKS_TEXTS.registerPending(pendingPapers) : null,
    can: { export: true },
    readOnlyReason: !yearEditableFor(y) ? MARKS_TEXTS.closedYear : null,
  });
}

/** CSV lines of the register (a header and a row per student, or per subject for a summary without names). */
export function registerCsvRows(dto: MarksRegisterDto): string[][] {
  if (!dto.names) return [['Subject', 'Students', 'Average', 'Average percent', 'Highest', 'Below pass'], ...dto.summary.map((s) => [s.subjectName, String(s.students), s.average === null ? '' : String(s.average), s.averagePercent === null ? '' : String(s.averagePercent), s.highest === null ? '' : String(s.highest), String(s.belowPass)])];
  const head = ['Roll', 'Student', ...dto.papers.flatMap((p) => [`${p.subjectName} total`, `${p.subjectName} grace`, `${p.subjectName} grade`]), 'Status'];
  const rows = dto.rows.map((r) => [r.roll === null ? '' : String(r.roll), r.name, ...r.cells.flatMap((c) => [c.code ?? (c.total === null ? '' : String(c.total)), c.grace > 0 ? String(c.grace) : '', c.grade ?? '']), r.status]);
  return [head, ...rows];
}

export { classLabelById, cellCovers };
