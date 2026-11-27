import { describe, expect, it } from 'vitest';
import { IMPORT_TEMPLATE_CSV } from '@/domain/staff';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellText, errorFileCsv, normalizeSheetDate, parseCsv, rowsFromCsv, rowsFromXlsx } from './importFile';

describe('parseCsv', () => {
  it('reads quoted cells, doubled quotes, line breaks inside quotes, CRLF and a BOM', () => {
    const rows = parseCsv('\uFEFFa,"b, c","d ""e"""\r\n1,"two\nlines",3\r\n');
    expect(rows).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', 'two\nlines', '3'],
    ]);
  });
  it('keeps a last row without a line break', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('rowsFromCsv', () => {
  it('reads the template: the first person is sheet row 2', () => {
    const { rows, missing } = rowsFromCsv(IMPORT_TEMPLATE_CSV);
    expect(missing).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ row: 2, name: 'Asha Rawal', designation: 'PRT Teacher', employmentType: 'Permanent', joiningDate: '2026-10-01' });
  });
  it('finds columns by name in any order, in any letter case, and skips blank lines', () => {
    const { rows } = rowsFromCsv('MOBILE,name,Designation,Employment Type,Joining Date\n9826000001,Bela,Peon,Permanent,01/10/2026\n,,,,\n9826000002,Chirag,Cook,Contract,2-3-2026\n');
    expect(rows.map((r) => [r.row, r.name, r.mobile, r.joiningDate])).toEqual([
      [2, 'Bela', '9826000001', '2026-10-01'],
      [4, 'Chirag', '9826000002', '2026-03-02'],
    ]);
  });
  it('names the required columns that are missing', () => {
    expect(rowsFromCsv('Name,Mobile\nAsha,9826000001\n').missing).toEqual(['Designation', 'Employment type', 'Joining date']);
  });
});

describe('dates and the error file', () => {
  it('turns Indian day-first dates into ISO dates and leaves ISO dates alone', () => {
    expect(normalizeSheetDate('7/8/2026')).toBe('2026-08-07');
    expect(normalizeSheetDate(' 2026-08-07 ')).toBe('2026-08-07');
  });
  it('lists only the rows that failed, quoting cells that need it', () => {
    const csv = errorFileCsv({
      total: 2,
      ok: 1,
      errors: 1,
      rows: [
        { row: 2, name: 'Asha', mobile: '9826000001', designation: 'PRT Teacher', ok: true, message: '' },
        { row: 3, name: 'Bela, B.', mobile: '123', designation: 'Peon', ok: false, message: 'Enter a valid 10-digit mobile' },
      ],
    });
    expect(csv).toBe('Row,Name,Mobile,Designation,Problem\n3,"Bela, B.",123,Peon,Enter a valid 10-digit mobile\n');
  });
});

describe('rowsFromXlsx', () => {
  it('reads the first sheet of a real .xlsx file: numbers, dates, text dates and blank lines', async () => {
    const bytes = readFileSync(join(process.cwd(), 'src/features/staff/fixtures/staff.xlsx'));
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const { rows, missing } = await rowsFromXlsx(buffer);
    expect(missing).toEqual([]);
    expect(rows.map((r) => [r.row, r.name, r.mobile, r.designation, r.employmentType, r.joiningDate, r.dob])).toEqual([
      [2, 'Asha Rawal', '9826011111', 'PRT Teacher', 'Permanent', '2026-10-01', '1992-04-18'],
      [4, 'Bela Shah', '9826022222', 'Peon', 'Contract', '2026-10-17', ''],
    ]);
  });
  it('turns cells into text', () => {
    expect(cellText(null)).toBe('');
    expect(cellText(9826011111)).toBe('9826011111');
    expect(cellText(new Date('2026-10-01T00:00:00Z'))).toBe('2026-10-01');
  });
});
