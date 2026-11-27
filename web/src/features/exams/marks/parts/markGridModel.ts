import type { MarkCellInputDto, MarkSheetDto, MarkStudentRowDto } from '@/api/dto/marks';
import { computePaperTotal, MARKS_ERRORS, parseMarkValue, sheetStats, type MarkValue } from '@/domain/marks';
import { cellKey, valueText } from '../marksGridUi';

/** What the person typed, by cell key. Only cells they touched are here; the rest is the server's value. */
export type Draft = Record<string, string>;

export type PaperTotal = ReturnType<typeof computePaperTotal>;

export interface GridCell {
  key: string;
  studentId: string;
  componentId: string;
  /** What the input shows. */
  text: string;
  /** The value that counts in the live total: the typed value when it is valid, null while it is wrong or empty. */
  value: MarkValue;
  /** The sentence for a wrong cell (M6), null when the cell is fine. */
  error: string | null;
  /** The typed text was a decimal that half marks will round: the stored value and the typed text. */
  rounded: { typed: string; stored: string } | null;
  /** Typed text that differs from what the server holds. */
  changed: boolean;
  /** No value in the cell (so Submit has to ask for it). */
  empty: boolean;
}

export interface GridRow {
  student: MarkStudentRowDto;
  cells: GridCell[];
  total: PaperTotal;
  /** Every cell holds a value. */
  complete: boolean;
  belowPass: boolean;
  /** The student has not left: the row counts and can be typed in. */
  active: boolean;
}

export interface FooterColumn {
  componentId: string;
  entered: number;
  average: number | null;
  highest: number | null;
}

export interface GridModel {
  rows: GridRow[];
  /** The cells to send: only those whose typed value differs from the server's. */
  changed: MarkCellInputDto[];
  /** Cells whose typed text is wrong. */
  invalid: GridCell[];
  /** Active students with at least one empty cell, and the key of the first empty cell in reading order. */
  emptyStudents: number;
  firstEmptyKey: string | null;
  /** Active students and those with every cell filled. */
  students: number;
  entered: number;
  footer: { average: number | null; highest: number | null; columns: FooterColumn[] };
}

const oneDecimal = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100);

/**
 * The grid as the person sees it right now: the server's values with their typed changes on top, checked and totalled by the same pure functions the server
 * uses (`parseMarkValue`, `computePaperTotal`, `sheetStats`). A typed change on a Submitted sheet may not clear a cell (MC11).
 */
export function buildGridModel(sheet: MarkSheetDto, draft: Draft): GridModel {
  const rows: GridRow[] = sheet.students.map((student) => {
    const cells: GridCell[] = sheet.components.map((component, i) => {
      const key = cellKey(student.studentId, component.id);
      const stored = student.cells[i]?.value ?? null;
      const typed = draft[key];
      if (typed === undefined) {
        return { key, studentId: student.studentId, componentId: component.id, text: valueText(stored), value: stored, error: null, rounded: null, changed: false, empty: stored === null };
      }
      const parsed = parseMarkValue(typed, component.max, { halfMarks: sheet.halfMarks, short: component.short });
      if (!parsed.ok) {
        return { key, studentId: student.studentId, componentId: component.id, text: typed, value: null, error: parsed.message, rounded: null, changed: true, empty: true };
      }
      const changed = parsed.value !== stored;
      const clears = sheet.status === 'submitted' && changed && parsed.value === null;
      return {
        key,
        studentId: student.studentId,
        componentId: component.id,
        text: typed,
        value: parsed.value,
        error: clears ? MARKS_ERRORS.CANNOT_CLEAR_SUBMITTED.message : null,
        rounded: parsed.rounded !== undefined ? { typed: typed.trim(), stored: valueText(parsed.value) } : null,
        changed,
        empty: parsed.value === null,
      };
    });
    const active = student.left === null;
    const total = computePaperTotal(
      cells.map((c, i) => ({ value: c.value, max: sheet.components[i]?.max ?? 0 })),
      student.total.grace,
    );
    const complete = cells.length > 0 && cells.every((c) => !c.empty);
    const belowPass =
      active &&
      complete &&
      !total.leftOut &&
      total.marks !== null &&
      (sheet.passMark !== null && total.max === sheet.sheetMax ? total.marks < sheet.passMark : sheet.passPercent !== null && total.percent !== null && total.percent < sheet.passPercent);
    return { student, cells, total, complete, belowPass, active };
  });

  const changed: MarkCellInputDto[] = [];
  const invalid: GridCell[] = [];
  let firstEmptyKey: string | null = null;
  let emptyStudents = 0;
  for (const row of rows) {
    if (!row.active) continue;
    let hasEmpty = false;
    for (const cell of row.cells) {
      if (cell.changed && cell.error === null) changed.push({ studentId: cell.studentId, componentId: cell.componentId, value: cell.text.trim() });
      if (cell.error !== null) invalid.push(cell);
      if (cell.empty) {
        hasEmpty = true;
        if (firstEmptyKey === null) firstEmptyKey = cell.key;
      }
    }
    if (hasEmpty) emptyStudents += 1;
  }

  const active = rows.filter((r) => r.active);
  const stats = sheetStats(active.map((r) => ({ marks: r.total.marks, percent: r.total.percent })));
  const columns: FooterColumn[] = sheet.components.map((component, i) => {
    const s = sheetStats(active.map((r) => ({ ...columnTotal(r.cells[i]?.value ?? null, component.max) })));
    return { componentId: component.id, entered: s.entered, average: oneDecimal(s.average), highest: s.highest };
  });

  return {
    rows,
    changed,
    invalid,
    emptyStudents,
    firstEmptyKey,
    students: active.length,
    entered: active.filter((r) => r.complete).length,
    footer: { average: oneDecimal(stats.average), highest: stats.highest, columns },
  };
}

/** One cell as a one-column paper, so the footer of a column uses the same total rules (AB zero, ML and EX not counted). */
function columnTotal(value: MarkValue, max: number): { marks: number | null; percent: number | null } {
  const t = computePaperTotal([{ value, max }]);
  return { marks: t.marks, percent: t.percent };
}

/** The reading order of the editable cells (row by row, component by component): the keys the arrow keys move between. */
export function editableKeys(rows: GridRow[]): string[][] {
  return rows.filter((r) => r.active).map((r) => r.cells.map((c) => c.key));
}
