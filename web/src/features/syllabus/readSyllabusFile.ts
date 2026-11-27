import { SYLLABUS_LIMITS } from '@/domain/syllabus';
import { cellText, parseCsv } from '@/features/staff/importFile';

/** The file the person picked cannot be used: the message says what to do. */
export class SyllabusFileError extends Error {}

export interface SyllabusSheet {
  fileName: string;
  headers: string[];
  /** Cell text, one array per sheet row under the headings. Blank rows stay in place so the server's row numbers match the sheet. */
  rows: string[][];
}

export const FILE_ACCEPT = '.xlsx,.csv';
const UNREADABLE = 'This file could not be read. Use the template.';

const isBlank = (row: readonly string[]): boolean => row.every((c) => c.trim() === '');

/** Reads the first sheet of an .xlsx file, loading the reader only when someone picks a spreadsheet. */
async function tableFromXlsx(file: Blob): Promise<string[][]> {
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file);
  return sheet.map((row) => row.map(cellText));
}

/** Turns a table of text cells into the headings and rows the server checks. Trailing blank rows are cut; blank rows in the middle stay. */
export function sheetFromTable(fileName: string, table: string[][]): SyllabusSheet {
  const headers = (table[0] ?? []).map((h) => h.trim());
  while (headers.length > 0 && headers[headers.length - 1] === '') headers.pop();
  if (headers.length === 0) throw new SyllabusFileError(UNREADABLE);
  const rows = table.slice(1).map((r) => headers.map((_, i) => (r[i] ?? '').trim()));
  while (rows.length > 0 && isBlank(rows[rows.length - 1] ?? [])) rows.pop();
  if (rows.length === 0) throw new SyllabusFileError('This file has no rows under the headings. Use the template.');
  if (rows.length > SYLLABUS_LIMITS.importRows) throw new SyllabusFileError(`Up to ${SYLLABUS_LIMITS.importRows.toLocaleString('en-IN')} rows.`);
  return { fileName, headers, rows };
}

/** Reads a syllabus file (.xlsx or .csv) in the browser. Throws SyllabusFileError with a message the person can act on. */
export async function readSyllabusFile(file: File): Promise<SyllabusSheet> {
  const isXlsx = /\.xlsx$/i.test(file.name);
  if (!isXlsx && !/\.csv$/i.test(file.name)) throw new SyllabusFileError('Use an Excel (.xlsx) or CSV file. Older .xls files: save as .xlsx first (File, Save as).');
  if (file.size > SYLLABUS_LIMITS.importMb * 1024 * 1024) throw new SyllabusFileError(`This file is larger than ${SYLLABUS_LIMITS.importMb} MB.`);
  let table: string[][];
  try {
    table = isXlsx ? await tableFromXlsx(file) : parseCsv(await file.text());
  } catch {
    throw new SyllabusFileError(UNREADABLE);
  }
  return sheetFromTable(file.name, table);
}
