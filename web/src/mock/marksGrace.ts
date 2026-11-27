import { computePaperTotal, passMarkInMarks, type MarkCode, type MarkPaperTotal, type MarkValue } from '@/domain/marks';
import type { ExamPaperRecord, ExamRecord, MarkGraceRecord, MarkSheetRecord, MockDb } from './db';
import {
  paperOfSheet,
  passPercentOf,
  rosterRows,
  sheetComponents,
  sheetsOfExam,
  type RosterIndex,
  type RosterRow,
} from './marksCore';

/**
 * Paper totals of one division across the parts of a paper, with the grace stored apart (Flow 15b-2, D20, 3.7). Moderation (b11), the register (b12) and
 * the class view read this one function, so the three always agree. The entered cells are never changed by grace.
 */

export interface PaperGroup {
  paper: ExamPaperRecord;
  /** One sheet for a whole paper, two for theory and practical. */
  sheets: MarkSheetRecord[];
  comps: { id: string; name: string; max: number }[];
  /** Sum of the component maximums (the paper maximum before ML and EX are left out). */
  paperMax: number;
}

export function paperGroups(db: MockDb, e: ExamRecord, divisionId: string): PaperGroup[] {
  const byPaper = new Map<string, MarkSheetRecord[]>();
  for (const s of sheetsOfExam(db, e.id)) {
    if (s.divisionId !== divisionId) continue;
    const list = byPaper.get(s.paperId);
    if (list) list.push(s);
    else byPaper.set(s.paperId, [s]);
  }
  const out: PaperGroup[] = [];
  for (const paper of e.papers) {
    const sheets = byPaper.get(paper.id);
    if (!sheets || sheets.length === 0) continue;
    const ordered = [...sheets].sort((a, b) => (a.part === b.part ? 0 : a.part === 'theory' ? -1 : 1));
    const comps = ordered.flatMap((s) => sheetComponents(e, paperOfSheet(e, s) as ExamPaperRecord, s.part).map((c) => ({ id: c.id, name: c.name, max: c.max })));
    out.push({ paper, sheets: ordered, comps, paperMax: comps.reduce((n, c) => n + c.max, 0) });
  }
  return out;
}

export const activeGraceOf = (db: MockDb, examId: string, studentId: string, paperId: string): MarkGraceRecord | undefined =>
  db.markGrace.find((g) => g.examId === examId && g.studentId === studentId && g.paperId === paperId && g.removedAt === undefined);

export interface StudentPaper {
  row: RosterRow;
  group: PaperGroup;
  values: MarkValue[];
  /** The total before grace. */
  total: MarkPaperTotal;
  /** Pass mark of the paper in marks, null when the scale has no pass mark. */
  passMark: number | null;
  grace: MarkGraceRecord | undefined;
  /** Every sheet of the paper is submitted (or locked): the total is final. */
  allSubmitted: boolean;
  corrected: boolean;
  code: MarkCode | null;
}

const isCode = (v: MarkValue): v is MarkCode => v === 'AB' || v === 'ML' || v === 'EX';

export function studentPapers(db: MockDb, e: ExamRecord, divisionId: string, idx: RosterIndex, today: string, groups = paperGroups(db, e, divisionId)): Map<string, StudentPaper[]> {
  const passPercent = passPercentOf(db, e);
  const out = new Map<string, StudentPaper[]>();
  for (const g of groups) {
    const first = g.sheets[0] as MarkSheetRecord;
    const rows = rosterRows(db, e, first, idx, today);
    const allSubmitted = g.sheets.every((s) => s.submitted);
    for (const row of rows) {
      const sid = row.student.id;
      const values = g.comps.map((c) => {
        for (const s of g.sheets) {
          const cell = s.values[sid]?.[c.id];
          if (cell) return cell[0];
        }
        return null;
      });
      const total = computePaperTotal(g.comps.map((c, i) => ({ value: values[i] ?? null, max: c.max })));
      const codes = values;
      const code = codes.length > 0 && codes.every((c) => c === codes[0]) && codes[0] !== null && isCode(codes[0] as MarkValue) ? (codes[0] as MarkCode) : null;
      const corrected = g.sheets.some((s) => !!s.corrections?.[sid] && g.comps.some((c) => !!s.corrections?.[sid]?.[c.id]));
      const list = out.get(sid) ?? [];
      list.push({
        row,
        group: g,
        values,
        total,
        passMark: passPercent === null ? null : passMarkInMarks(passPercent, g.paperMax),
        grace: activeGraceOf(db, e.id, sid, g.paper.id),
        allSubmitted,
        corrected,
        code,
      });
      out.set(sid, list);
    }
  }
  return out;
}

/** The total of one student in one paper group, read straight from the sheets (no roster needed). */
export function paperTotalOf(g: PaperGroup, studentId: string): MarkPaperTotal {
  const cells = g.comps.map((c) => {
    let value: MarkValue = null;
    for (const s of g.sheets) {
      const cell = s.values[studentId]?.[c.id];
      if (cell) {
        value = cell[0];
        break;
      }
    }
    return { value, max: c.max };
  });
  return computePaperTotal(cells);
}
