import { describe, expect, it } from 'vitest';
import { draftFromTable, ImportFileError } from './readTable';
import { readZipEntries, ZipError } from './zip';

/** Builds a zip with stored (uncompressed) entries: local headers, central directory, end record. */
function makeZip(files: { name: string; size: number }[], comment = ''): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];
  const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
  for (const f of files) {
    const name = enc.encode(f.name);
    const body = new Uint8Array(f.size);
    const local = Uint8Array.from([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(f.size), ...u32(f.size), ...u16(name.length), ...u16(0), ...name]);
    parts.push(local, body);
    central.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(f.size), ...u32(f.size), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]));
    offset += local.length + body.length;
  }
  const directorySize = central.reduce((n, c) => n + c.length, 0);
  const note = enc.encode(comment);
  const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(directorySize), ...u32(offset), ...u16(note.length), ...note]);
  return new Blob([...parts, ...central, end]);
}

describe('zip reader', () => {
  it('lists names and unpacked sizes without reading the files', async () => {
    const zip = makeZip([
      { name: 'BOP-2026-0101.jpg', size: 1500 },
      { name: 'photos/', size: 0 },
      { name: 'photos/BOP-2026-0102.png', size: 2500 },
    ]);
    expect(await readZipEntries(zip)).toEqual([
      { name: 'BOP-2026-0101.jpg', size: 1500 },
      { name: 'photos/', size: 0 },
      { name: 'photos/BOP-2026-0102.png', size: 2500 },
    ]);
  });

  it('finds the end record when the zip has a comment', async () => {
    const zip = makeZip([{ name: 'a.jpg', size: 10 }], 'made by the office');
    expect((await readZipEntries(zip)).map((e) => e.name)).toEqual(['a.jpg']);
  });

  it('reads accented UTF-8 names', async () => {
    const zip = makeZip([{ name: 'Kavitā.jpg', size: 5 }]);
    expect((await readZipEntries(zip))[0]?.name).toBe('Kavitā.jpg');
  });

  it('refuses a file that is not a zip, with a message', async () => {
    await expect(readZipEntries(new Blob(['this is not a zip file at all, just text'.repeat(4)]))).rejects.toBeInstanceOf(ZipError);
    await expect(readZipEntries(new Blob(['x']))).rejects.toThrow('could not be read');
  });
});

describe('reading a student sheet', () => {
  it('keeps the headings and trims the cells, dropping blank rows', () => {
    const d = draftFromTable('s.csv', [['First name', 'Surname', ''], [' Aarav ', 'Patel', ''], ['', '', ''], ['Diya', 'Shah']]);
    expect(d).toEqual({ fileName: 's.csv', headers: ['First name', 'Surname'], rows: [['Aarav', 'Patel'], ['Diya', 'Shah']] });
  });

  it('refuses a file with no headings, no rows or too many rows', () => {
    expect(() => draftFromTable('s.csv', [])).toThrow(ImportFileError);
    expect(() => draftFromTable('s.csv', [['First name']])).toThrow('The file has no rows.');
    const many = [['First name'], ...Array.from({ length: 5001 }, () => ['A'])];
    expect(() => draftFromTable('s.csv', many)).toThrow('5,000 rows or fewer');
  });
});
