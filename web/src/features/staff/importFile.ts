import type { ImportCheckDto } from '@/api/dto/staff';
import { IMPORT_COLUMN_KEYS, IMPORT_COLUMNS, type ImportRowInput } from '@/domain/staff';

/** The columns a sheet cannot go without. The rest (email, gender, date of birth) may be blank. */
const REQUIRED_COLUMNS = ['Name', 'Mobile', 'Designation', 'Employment type', 'Joining date'] as const;

/** Reads CSV text into rows of cells. Handles quoted cells, doubled quotes, commas and line breaks inside quotes, CRLF and a BOM. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** 17/10/2026 and 17-10-2026 are how people type dates in India; the server wants 2026-10-17. */
export function normalizeSheetDate(value: string): string {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value.trim());
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : value.trim();
}

export interface SheetRows {
  rows: ImportRowInput[];
  /** Required columns that are not in the header row. */
  missing: string[];
}

/** Turns CSV text into import rows. Row numbers are sheet rows: the header is row 1, so the first person is row 2. */
export function rowsFromCsv(text: string): SheetRows {
  return rowsFromTable(parseCsv(text));
}

/** A spreadsheet cell as text: dates become 2026-10-01, numbers lose any ".0", empty cells become "". */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  return String(value);
}

/** Reads the first sheet of an .xlsx file. The reader is loaded only when someone picks a spreadsheet. */
export async function rowsFromXlsx(file: Blob | ArrayBuffer): Promise<SheetRows> {
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file);
  return rowsFromTable(sheet.map((row) => row.map(cellText)));
}

/** Header row plus people, as text cells (the common step of CSV and Excel). */
export function rowsFromTable(table: string[][]): SheetRows {
  const header = table[0]?.map((h) => h.trim().toLowerCase()) ?? [];
  const index = new Map<keyof Omit<ImportRowInput, 'row'>, number>();
  header.forEach((h, i) => {
    const key = IMPORT_COLUMN_KEYS[h];
    if (key && !index.has(key)) index.set(key, i);
  });
  const missing = REQUIRED_COLUMNS.filter((name) => !index.has(IMPORT_COLUMN_KEYS[name.toLowerCase()]!));
  if (missing.length > 0) return { rows: [], missing: [...missing] };

  const rows: ImportRowInput[] = [];
  table.slice(1).forEach((cells, i) => {
    if (cells.every((c) => c.trim() === '')) return;
    const get = (key: keyof Omit<ImportRowInput, 'row'>) => (cells[index.get(key) ?? -1] ?? '').trim();
    rows.push({
      row: i + 2,
      name: get('name'),
      mobile: get('mobile'),
      email: get('email'),
      designation: get('designation'),
      employmentType: get('employmentType'),
      joiningDate: normalizeSheetDate(get('joiningDate')),
      gender: get('gender'),
      dob: normalizeSheetDate(get('dob')),
    });
  });
  return { rows, missing: [] };
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The rows that did not pass, with the reason, so the school can fix the sheet and upload it again. */
export function errorFileCsv(check: ImportCheckDto): string {
  const lines = [['Row', 'Name', 'Mobile', 'Designation', 'Problem'].join(',')];
  for (const r of check.rows.filter((x) => !x.ok)) lines.push([r.row, r.name, r.mobile, r.designation, r.message].map(csvCell).join(','));
  return `${lines.join('\n')}\n`;
}

/** Starts a download of text in the browser. */
export function downloadText(fileName: string, text: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export { IMPORT_COLUMNS };
