import { OPENING_FILE_ERROR, OPENING_ROWS_MAX } from '@/domain/fees';
import { cellText, parseCsv } from '@/features/staff/importFile';

export interface OpeningTable {
  fileName: string;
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
export async function readOpeningTable(file: File): Promise<OpeningTable> {
  const isXlsx = /\.xlsx$/i.test(file.name);
  if (!isXlsx && !/\.csv$/i.test(file.name)) throw new Error(`${OPENING_FILE_ERROR}. Older .xls files: save as .xlsx first (File, Save as).`);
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
  if (rows.length > OPENING_ROWS_MAX) throw new Error(`Use ${OPENING_ROWS_MAX.toLocaleString('en-IN')} rows or fewer. Split the file and upload it in parts.`);
  return { fileName: file.name, headers, rows };
}

export const OPENING_TEMPLATE = ['Admission number,Amount,Year the dues belong to,Remarks', 'ADM/2025/0001,12000,2025-26,Tuition balance', 'ADM/2025/0002,-1500,2025-26,Advance paid'].join('\n');
