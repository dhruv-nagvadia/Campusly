import { MARK_IMPORT_MAX_BYTES, MARK_IMPORT_MAX_ROWS, MARKS_TEXTS } from '@/domain/marks';
import { cellText, parseCsv } from '@/features/staff/importFile';

/** The file the person picked cannot be used: the message says what to do (screen b5). */
export class MarksFileError extends Error {}

export interface MarksSheetFile {
  fileName: string;
  size: number;
  headers: string[];
  /** Cell text, one array per row under the headings. Blank rows stay in place so the server's row numbers match the file. */
  rows: string[][];
}

export const MARKS_FILE_ACCEPT = '.csv,.xlsx';

const isBlank = (row: readonly string[]): boolean => row.every((c) => c.trim() === '');

/** Reads the first sheet of an .xlsx file, loading the reader only when someone picks a spreadsheet. */
async function tableFromXlsx(file: Blob): Promise<string[][]> {
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file);
  return sheet.map((row) => row.map(cellText));
}

/** The text of a file; `Blob.text()` where the browser has it, a FileReader elsewhere. */
function textOf(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/** Turns a table of text cells into the headings and rows the server checks. Trailing blank rows are cut; blank rows in the middle stay. */
export function marksFileFromTable(fileName: string, size: number, table: string[][]): MarksSheetFile {
  const headers = (table[0] ?? []).map((h) => h.trim());
  while (headers.length > 0 && headers[headers.length - 1] === '') headers.pop();
  if (headers.length === 0) throw new MarksFileError(MARKS_TEXTS.importFileUnreadable);
  const rows = table.slice(1).map((r) => headers.map((_, i) => (r[i] ?? '').trim()));
  while (rows.length > 0 && isBlank(rows[rows.length - 1] ?? [])) rows.pop();
  if (rows.length === 0) throw new MarksFileError(MARKS_TEXTS.importNothing);
  if (rows.length > MARK_IMPORT_MAX_ROWS) throw new MarksFileError(MARKS_TEXTS.importTooMany);
  return { fileName, size, headers, rows };
}

/** Reads a marks file (.csv or .xlsx) in the browser. Throws MarksFileError with a sentence the person can act on. */
export async function readMarksFile(file: File): Promise<MarksSheetFile> {
  const isXlsx = /\.xlsx$/i.test(file.name);
  if (!isXlsx && !/\.csv$/i.test(file.name)) throw new MarksFileError('Choose a .csv or .xlsx file.');
  if (file.size > MARK_IMPORT_MAX_BYTES) throw new MarksFileError('This file is larger than 2 MB.');
  let table: string[][];
  try {
    table = isXlsx ? await tableFromXlsx(file) : parseCsv(await textOf(file));
  } catch {
    throw new MarksFileError(MARKS_TEXTS.importFileUnreadable);
  }
  return marksFileFromTable(file.name, file.size, table);
}
