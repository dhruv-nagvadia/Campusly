import type { CreateDraftInput } from '@/api/dto/studentImport';
import { IMPORT_MAX_ROWS } from '@/domain/students';
import { IMPORT_FILE_ERROR, IMPORT_NO_HEADINGS, IMPORT_NO_ROWS, IMPORT_TOO_MANY } from '@/lib/validationStudentImport';
import { cellText, parseCsv } from '../staff/importFile';

/** A file the person picked could not be used: the message says what to do. */
export class ImportFileError extends Error {}

const isBlank = (row: string[]): boolean => row.every((c) => c.trim() === '');

/** Turns a table of text cells into the draft the server keeps: the heading row and the rows under it. Blank rows are dropped. */
export function draftFromTable(fileName: string, table: string[][]): CreateDraftInput {
  const headers = (table[0] ?? []).map((h) => h.trim());
  while (headers.length > 0 && headers[headers.length - 1] === '') headers.pop();
  if (headers.length === 0) throw new ImportFileError(IMPORT_NO_HEADINGS);
  const rows = table
    .slice(1)
    .filter((r) => !isBlank(r))
    .map((r) => headers.map((_, i) => (r[i] ?? '').trim()));
  if (rows.length === 0) throw new ImportFileError(IMPORT_NO_ROWS);
  if (rows.length > IMPORT_MAX_ROWS) throw new ImportFileError(IMPORT_TOO_MANY);
  return { fileName, headers, rows };
}

/** Reads the first sheet of an .xlsx file, loading the reader only when someone picks a spreadsheet. */
async function tableFromXlsx(file: Blob): Promise<string[][]> {
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file);
  return sheet.map((row) => row.map(cellText));
}

/** Reads a student file (.xlsx or .csv) into a draft. Throws ImportFileError with a message the person can act on. */
export async function readStudentFile(file: File): Promise<CreateDraftInput> {
  const isXlsx = /\.xlsx$/i.test(file.name);
  if (!isXlsx && !/\.csv$/i.test(file.name)) throw new ImportFileError(`${IMPORT_FILE_ERROR} Older .xls files: save as .xlsx first (File, Save as).`);
  let table: string[][];
  try {
    table = isXlsx ? await tableFromXlsx(file) : parseCsv(await file.text());
  } catch {
    throw new ImportFileError('This file could not be read. Check that it is a real .xlsx or CSV file and is not password protected.');
  }
  return draftFromTable(file.name, table);
}
