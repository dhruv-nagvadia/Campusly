import { RTE_FILE_ERROR, RTE_IMPORT_MAX_ROWS } from '@/domain/enquiries';
import { cellText, parseCsv } from '@/features/staff/importFile';

export interface RteTable {
  headers: string[];
  rows: string[][];
}

/** The text of a file (FileReader works in every browser). */
function readText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsText(file);
  });
}

/** Reads an .xlsx (first sheet) or CSV file into a heading row and data rows. Throws a plain message the screen can show. */
export async function readRteTable(file: File): Promise<RteTable> {
  const isXlsx = /\.xlsx$/i.test(file.name);
  if (!isXlsx && !/\.csv$/i.test(file.name)) throw new Error(`${RTE_FILE_ERROR}. Older .xls files: save as .xlsx first (File, Save as).`);
  let table: string[][];
  try {
    if (isXlsx) {
      const { readSheet } = await import('read-excel-file/browser');
      table = (await readSheet(file)).map((row) => row.map(cellText));
    } else {
      table = parseCsv(await readText(file));
    }
  } catch {
    throw new Error('This file could not be read. Check that it is a real .xlsx or CSV file and is not password protected.');
  }
  const headers = (table[0] ?? []).map((h) => h.trim());
  if (headers.every((h) => h === '')) throw new Error('The first row must have the column headings.');
  const rows = table
    .slice(1)
    .map((r) => headers.map((_, i) => (r[i] ?? '').trim()))
    .filter((r) => r.some((c) => c !== ''));
  if (rows.length === 0) throw new Error('The file has no rows.');
  if (rows.length > RTE_IMPORT_MAX_ROWS) throw new Error(`Use ${RTE_IMPORT_MAX_ROWS} rows or fewer. Split the file and upload it in parts.`);
  return { headers, rows };
}
