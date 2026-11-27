import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  ErrorFileDto,
  FixCellDto,
  ImportCheckDto,
  ImportDraftDto,
  ImportHistoryDto,
  ImportResultDto,
  ImportStateDto,
  PhotoPreviewDto,
  PhotoResultDto,
  RollBackResultDto,
} from '@/api/dto/studentImport';
import { guessField, IMPORT_TEMPLATE_CSV, IMPORT_FIELDS } from '@/domain/students';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { importClassKey, importFault, importGender, parseImportDate } from './importService';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

const call = (method: string, url: string, token: string, body?: unknown): Promise<Res> => {
  const [path, query] = url.split('?');
  const params = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
  return handleMockRequest({ method, url: path ?? url, body, token, params });
};
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal');
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer');
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal');
const coordinator = () => signIn('9825030006', (w) => w.roleKey === 'coordinator');
const counsellor = () => signIn('9825040002', (w) => w.roleKey === 'counsellor');
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher');
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const viewOnly = () => signIn('9825020004', (w) => w.kind === 'trust');

const SCHOOL = '/schools/sch_bop';
const BOP_COUNT = 546 + 3; // 546 in the Current year plus the 3 children already admitted for the Upcoming year (Flow 10 seed)
const IMP = `${SCHOOL}/students/import`;

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
  importFault.afterStudents = null;
});

const HEAD = ['First name', 'Surname', 'Date of birth', 'Gender', 'Class', 'Division', 'Guardian name', 'Guardian mobile'];
let phone = 9876500100;
const nextPhone = () => String(++phone);
const row = (first: string, last: string, dob: string, gender: string, cls: string, div: string, guardian: string, mobile = nextPhone()): string[] => [first, last, dob, gender, cls, div, guardian, mobile];
const alpha = (i: number): string => String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + (Math.floor(i / 26) % 26));
const good = (n: number): string[][] => Array.from({ length: n }, (_, i) => row(`Mitul${alpha(i)}`, 'Kothari', '14/08/2016', i % 2 ? 'Female' : 'Male', '6', 'A', 'Rajan Kothari'));

async function draft(t: string, rows: string[][], headers = HEAD, fileName = 'students.csv'): Promise<ImportDraftDto> {
  return ok<ImportDraftDto>(await call('POST', `${IMP}/drafts`, t, { fileName, headers, rows }));
}
const check = async (t: string, id: string, query = '') => ok<ImportCheckDto>(await call('GET', `${IMP}/drafts/${id}/check${query}`, t));
const commit = (t: string, id: string) => call('POST', `${IMP}/drafts/${id}/commit`, t);
const bopStudents = () => getDb().students.filter((s) => s.schoolId === 'sch_bop');

describe('import: reading values', () => {
  it('reads dates written the way people write them in India', () => {
    expect(parseImportDate('14/08/2014')).toBe('2014-08-14');
    expect(parseImportDate('14-08-2014')).toBe('2014-08-14');
    expect(parseImportDate('2014-08-14')).toBe('2014-08-14');
    expect(parseImportDate('4/8/2014')).toBe('2014-08-04');
    expect(parseImportDate('31/02/2014')).toBeNull();
    expect(parseImportDate('2014-13-01')).toBeNull();
    expect(parseImportDate('hello')).toBeNull();
  });

  it('reads gender and class in common spellings', () => {
    expect(importGender('M')).toBe('male');
    expect(importGender('girl')).toBe('female');
    expect(importGender('Other')).toBe('other');
    expect(importGender('unknown')).toBeNull();
    expect(importClassKey('6')).toBe('6');
    expect(importClassKey('Class 6')).toBe('6');
    expect(importClassKey('Std. 10')).toBe('10');
    expect(importClassKey('6th')).toBe('6');
    expect(importClassKey('Nursery')).toBe('nursery');
    expect(importClassKey('Jr KG')).toBe('jr_kg');
    expect(importClassKey('13')).toBeNull();
    expect(importClassKey('zzz')).toBeNull();
  });

  it('knows the template and the headings people use', () => {
    expect(IMPORT_TEMPLATE_CSV.split('\n')[0]).toContain('First name');
    expect(guessField('DOB')).toBe('dob');
    expect(guessField('Std')).toBe('class');
    expect(guessField('Mobile No')).toBe('guardianMobile');
    expect(guessField('Favourite colour')).toBeNull();
  });
});

describe('import: access and the draft', () => {
  it('lets the Principal and the Administrative Officer import, and nobody else', async () => {
    for (const who of [await principal(), await officer()]) {
      const s = ok<ImportStateDto>(await call('GET', IMP, who));
      expect(s.can.import).toBe(true);
      expect(s.readOnlyReason).toBeNull();
      expect(s.draft).toBeNull();
      expect(s.yearName).toMatch(/^\d{4}-\d{2}$/);
    }
    for (const who of [await vice(), await coordinator(), await counsellor()]) {
      expect(ok<ImportStateDto>(await call('GET', IMP, who)).can.import).toBe(false);
      expect(code(await call('POST', `${IMP}/drafts`, who, { fileName: 'a.csv', headers: HEAD, rows: good(1) }))).toBe('NOT_ALLOWED');
    }
    expect(code(await call('GET', IMP, await teacher()))).toBe('NOT_ALLOWED');
    for (const who of [await owner(), await viewOnly()]) {
      expect(code(await call('POST', `${IMP}/drafts`, who, { fileName: 'a.csv', headers: HEAD, rows: good(1) }))).toBe('READ_ONLY');
    }
    expect(ok<ImportStateDto>(await call('GET', IMP, await vice())).readOnlyReason).toBe('Your role can only view students.');
  });

  it('keeps the file as a draft and guesses the columns from its own headings', async () => {
    const t = await officer();
    const d = await draft(t, [['Aanya', 'Bhatt', '03/05/2016', 'F', '6', 'B', 'Rekha Bhatt', '9876511111', 'BOP/2026/0900']], ['Student Name', 'Last Name', 'DOB', 'Sex', 'Std', 'Section', 'Parent Name', 'Mobile No', 'GR No']);
    expect(d.mapping.firstName).toBe(0);
    expect(d.mapping.lastName).toBe(1);
    expect(d.mapping.dob).toBe(2);
    expect(d.mapping.gender).toBe(3);
    expect(d.mapping.class).toBe(4);
    expect(d.mapping.division).toBe(5);
    expect(d.mapping.guardianName).toBe(6);
    expect(d.mapping.guardianMobile).toBe(7);
    expect(d.mapping.admissionNo).toBe(8);
    expect(d.mapping.aadhaar).toBeNull();
    expect(d.missing).toEqual([]);
    expect(d.rowCount).toBe(1);
    expect(d.sample.length).toBe(1);
    expect(d.expiresAt - d.startedAt).toBe(7 * 86_400_000);
    // nothing is saved yet
    expect(bopStudents().length).toBe(BOP_COUNT);
  });

  it('refuses a wrong file type, no rows, too many rows, and blank rows do not count', async () => {
    const t = await officer();
    expect(code(await call('POST', `${IMP}/drafts`, t, { fileName: 'students.pdf', headers: HEAD, rows: good(2) }))).toBe('FILE_TYPE');
    expect(code(await call('POST', `${IMP}/drafts`, t, { fileName: 'students.csv', headers: HEAD, rows: [] }))).toBe('NO_ROWS');
    expect(code(await call('POST', `${IMP}/drafts`, t, { fileName: 'students.csv', headers: HEAD, rows: [['', '', '', '', '', '', '', '']] }))).toBe('NO_ROWS');
    expect(code(await call('POST', `${IMP}/drafts`, t, { fileName: 'students.csv', headers: [], rows: good(2) }))).toBe('VALIDATION_ERROR');
    const big = Array.from({ length: 5001 }, () => row('A', 'B', '1/1/2016', 'M', '6', 'A', 'G', '9876500000'));
    const tooMany = await call('POST', `${IMP}/drafts`, t, { fileName: 'students.csv', headers: HEAD, rows: big });
    expect(code(tooMany)).toBe('TOO_MANY_ROWS');
    expect(message(tooMany)).toContain('5,000 rows or fewer');
    const withBlank = await draft(t, [...good(2), ['', '', '', '', '', '', '', ''], ...good(1)]);
    expect(withBlank.rowCount).toBe(3);
  });

  it('allows one open draft per school; the uploader or the Principal continues it', async () => {
    const o = await officer();
    const p = await principal();
    const d = await draft(o, good(2));
    expect(code(await call('POST', `${IMP}/drafts`, p, { fileName: 'b.csv', headers: HEAD, rows: good(1) }))).toBe('DRAFT_EXISTS');
    const state = ok<ImportStateDto>(await call('GET', IMP, p));
    expect(state.draft?.id).toBe(d.id);
    expect(state.draft?.canContinue).toBe(true);
    expect(ok<ImportDraftDto>(await call('GET', `${IMP}/drafts/${d.id}`, p)).id).toBe(d.id);
    // a Principal's draft cannot be continued by the officer
    ok(await call('DELETE', `${IMP}/drafts/${d.id}`, o));
    const d2 = await draft(p, good(2));
    const denied = await call('GET', `${IMP}/drafts/${d2.id}`, o);
    expect(code(denied)).toBe('DRAFT_NOT_YOURS');
    expect(message(denied)).toContain('Kiran Desai');
    expect(ok<ImportStateDto>(await call('GET', IMP, o)).draft?.canContinue).toBe(false);
  });

  it('removes a draft after 7 days and then allows a new one', async () => {
    const o = await officer();
    const d = await draft(o, good(2));
    getDb().importJobs.find((j) => j.id === d.id)!.expiresAt = Date.now() - 1;
    expect(ok<ImportStateDto>(await call('GET', IMP, o)).draft).toBeNull();
    expect(code(await call('GET', `${IMP}/drafts/${d.id}`, o))).toBe('NOT_FOUND');
    await draft(o, good(1));
  });

  it('discards a draft', async () => {
    const o = await officer();
    const d = await draft(o, good(2));
    ok(await call('DELETE', `${IMP}/drafts/${d.id}`, o));
    expect(ok<ImportStateDto>(await call('GET', IMP, o)).draft).toBeNull();
    expect(getDb().importJobs.length).toBe(0);
  });

  it('does not show a draft of another school', async () => {
    const o = await officer();
    const d = await draft(o, good(1));
    const sat = await signIn('9825030007', (w) => w.roleKey === 'principal');
    expect(code(await call('GET', `/schools/sch_sat/students/import/drafts/${d.id}`, sat))).toBe('NOT_FOUND');
    expect(ok<ImportStateDto>(await call('GET', '/schools/sch_sat/students/import', sat)).draft).toBeNull();
  });

  it('saves the mapping: required columns, one field per column', async () => {
    const o = await officer();
    const d = await draft(o, good(2));
    const m = { ...d.mapping };
    const noDob = await call('PUT', `${IMP}/drafts/${d.id}/mapping`, o, { mapping: { ...m, dob: null } });
    expect(code(noDob)).toBe('MAPPING_INCOMPLETE');
    expect(fields(noDob).dob).toBe('Choose the column for Date of birth');
    const twice = await call('PUT', `${IMP}/drafts/${d.id}/mapping`, o, { mapping: { ...m, middleName: m.firstName } });
    expect(code(twice)).toBe('COLUMN_USED');
    expect(code(await call('PUT', `${IMP}/drafts/${d.id}/mapping`, o, { mapping: { ...m, middleName: 40 } }))).toBe('COLUMN_UNKNOWN');
    const saved = ok<ImportDraftDto>(await call('PUT', `${IMP}/drafts/${d.id}/mapping`, o, { mapping: { ...m, gender: 3 } }));
    expect(saved.mapping.gender).toBe(3);
  });

  it('will not check a file whose required columns are not chosen', async () => {
    const o = await officer();
    const d = await draft(o, good(2), ['First name', 'Surname', 'Class']);
    expect(d.missing).toContain('dob');
    expect(code(await call('GET', `${IMP}/drafts/${d.id}/check`, o))).toBe('MAPPING_INCOMPLETE');
    expect(code(await commit(o, d.id))).toBe('MAPPING_INCOMPLETE');
  });
});

describe('import: checking rows', () => {
  it('accepts a clean file', async () => {
    const o = await officer();
    const d = await draft(o, good(5));
    const c = await check(o, d.id, '?filter=all');
    expect(c.summary).toMatchObject({ total: 5, valid: 5, errors: 0, notices: 0, inlineFix: true, canImport: true, importReason: null });
    expect(c.rows.length).toBe(5);
    expect(c.rows[0]?.row).toBe(2);
    expect(c.rows[0]?.status).toBe('ok');
  });

  it('finds every kind of row error with a message that says how to fix it', async () => {
    const o = await officer();
    const db = getDb();
    const existing = db.students.find((s) => s.schoolId === 'sch_bop')!;
    const rows: string[][] = [
      row('', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan'), // 2 required
      row('Dev', 'Kothari', '31/02/2016', 'Male', '6', 'A', 'Rajan'), // 3 bad date
      row('Dev', 'Kothari', '14/08/2090', 'Male', '6', 'A', 'Rajan'), // 4 future
      row('Dev', 'Kothari', '14/08/2016', 'Robot', '6', 'A', 'Rajan'), // 5 gender
      row('Dev', 'Kothari', '14/08/2016', 'Male', '13', 'A', 'Rajan'), // 6 class
      row('Dev', 'Kothari', '14/08/2016', 'Male', '6', 'Z', 'Rajan'), // 7 division
      row('Dev', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan', '12345'), // 8 mobile
      row('Dev', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan', '5876500000'), // 9 mobile starts with 5
      row('Dev1', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan'), // 10 first name digit
      row('Aarav', 'Kothari', '14/08/2016', 'Male', '6', 'A', ''), // 11 guardian missing
      row(existing.firstName, existing.lastName, existing.dob, 'Male', '6', 'A', 'Rajan'), // 12 already in school
      row('Twin', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan'), // 13 ok
      row('twin', 'KOTHARI', '14/08/2016', 'Male', '6', 'A', 'Rajan'), // 14 same as row 13
    ];
    const d = await draft(o, rows);
    const c = await check(o, d.id, '?filter=all&pageSize=100');
    const byRow = (n: number) => c.rows.find((r) => r.row === n)!;
    expect(byRow(2).problems.map((p) => p.message)).toContain('First name is required');
    expect(byRow(3).problems[0]?.message).toBe('Date of birth must look like 14/08/2014 or 2014-08-14');
    expect(byRow(4).problems[0]?.message).toBe('Date of birth cannot be in the future');
    expect(byRow(5).problems[0]?.message).toBe('Gender must be Male, Female or Other');
    expect(byRow(6).problems[0]?.message).toBe('Class 13 is not in this school');
    expect(byRow(7).problems[0]?.message).toBe('Division Z is not in Class 6');
    expect(byRow(8).problems[0]?.message).toBe('Mobile must be 10 digits starting with 6, 7, 8 or 9');
    expect(byRow(9).problems[0]?.field).toBe('guardianMobile');
    expect(byRow(10).problems[0]?.field).toBe('firstName');
    expect(byRow(11).problems[0]?.message).toBe('Guardian name is required');
    expect(byRow(12).problems[0]?.message).toContain('already in the school');
    expect(byRow(13).status).toBe('ok');
    expect(byRow(14).problems[0]?.message).toBe('Same name and date of birth as row 13 in this file');
    expect(c.summary.errors).toBe(12);
    expect(c.summary.canImport).toBe(false);
    expect(c.summary.importReason).toBe('12 rows have errors. Fix them to import.');
  });

  it('checks admission numbers, relation and the optional columns', async () => {
    const o = await officer();
    const taken = bopStudents()[0]!.admissionNo;
    const head = [...HEAD, 'Admission number', 'Guardian relation', 'Blood group', 'PIN code', 'Mother tongue'];
    const rows = [
      [...row('Aa', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), taken, 'Father', 'B+', '380015', 'Gujarati'],
      [...row('Bb', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), 'BOP/2026/9001', 'Cousin', 'B+', '380015', 'Gujarati'],
      [...row('Cc', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), 'BOP/2026/9002', 'Mother', 'Z+', '380015', 'Gujarati'],
      [...row('Dd', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), 'BOP/2026/9002', 'Mother', 'B-', '38001', 'Klingon'],
    ];
    const d = await draft(o, rows, head);
    const c = await check(o, d.id, '?filter=all');
    const msgs = (n: number) => c.rows.find((r) => r.row === n)!.problems.map((p) => p.message);
    expect(msgs(2)).toEqual([`Admission number ${taken} is already used`]);
    expect(msgs(3)[0]).toContain('Relation must be Father, Mother');
    expect(msgs(4)).toEqual(['Blood group must be A+, A-, B+, B-, O+, O-, AB+, AB-']);
    expect(msgs(5)).toEqual(['Same admission number as row 4', 'Mother tongue is not in the list', 'PIN code has 6 digits']);
  });

  it('refuses a row for a full division and counts the seats row by row', async () => {
    const o = await officer();
    const db = getDb();
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const cls = db.classes.find((c) => c.yearId === y.id && c.key === '6')!;
    const div = db.divisions.find((d) => d.classId === cls.id && d.name === 'A')!;
    div.capacity = div.enrolled + 2;
    const d = await draft(o, good(4));
    const c = await check(o, d.id, '?filter=errors');
    expect(c.summary.errors).toBe(2);
    expect(c.rows[0]?.problems[0]?.message).toBe(`6-A is full (${div.capacity})`);
    expect(c.rows.map((r) => r.row)).toEqual([4, 5]);
  });

  it('treats a mobile that a family already has as a sibling link, not an error', async () => {
    const o = await officer();
    const db = getDb();
    const g = db.guardians.find((x) => db.families.some((f) => f.id === x.familyId && f.schoolId === 'sch_bop'))!;
    const family = db.families.find((f) => f.id === g.familyId)!;
    const rows = [row('Sib', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan', g.mobile), row('Pair', 'Solanki', '14/08/2016', 'Male', '6', 'A', 'Dilip', '9876522222'), row('Pairb', 'Solanki', '14/08/2014', 'Female', '8', 'A', 'Dilip', '9876522222')];
    const d = await draft(o, rows);
    const c = await check(o, d.id, '?filter=all');
    expect(c.summary.errors).toBe(0);
    expect(c.summary.notices).toBe(2);
    expect(c.summary.canImport).toBe(true);
    expect(c.rows[0]).toMatchObject({ status: 'notice', notice: `Linked as sibling of ${family.name}` });
    expect(c.rows[1]?.status).toBe('ok');
    expect(c.rows[2]?.notice).toBe('Same mobile as row 3: they join one family');
    expect((await check(o, d.id, '?filter=notices')).rows.length).toBe(2);
  });

  it('pages the rows and filters errors, notices and all', async () => {
    const o = await officer();
    const db = getDb();
    for (const dv of db.divisions) dv.capacity = 500;
    const rows = [...good(60), row('', 'X', '1/1/2016', 'M', '6', 'A', 'G')];
    const d = await draft(o, rows);
    const all = await check(o, d.id, '?filter=all&page=2&pageSize=25');
    expect(all.matching).toBe(61);
    expect(all.rows.length).toBe(25);
    expect(all.rows[0]?.row).toBe(27);
    const errs = await check(o, d.id);
    expect(errs.rows.length).toBe(1);
    expect(errs.rows[0]?.row).toBe(62);
    expect(errs.fields).toContain('firstName');
  });
});

describe('import: fixing rows on screen', () => {
  it('fixes one cell, checks the row again and turns Import on at 0 errors', async () => {
    const o = await officer();
    const rows = [...good(3), row('Fixit', 'Kothari', '14/08/2090', 'Male', '6', 'A', 'Rajan')];
    const d = await draft(o, rows);
    expect((await check(o, d.id)).summary.canImport).toBe(false);
    const bad = ok<FixCellDto>(await call('PATCH', `${IMP}/drafts/${d.id}/rows/5`, o, { field: 'dob', value: '14/08/2016' }));
    expect(bad.row.status).toBe('ok');
    expect(bad.row.cells.dob).toBe('14/08/2016');
    expect(bad.summary.errors).toBe(0);
    expect(bad.summary.canImport).toBe(true);
    const again = ok<FixCellDto>(await call('PATCH', `${IMP}/drafts/${d.id}/rows/5`, o, { field: 'gender', value: 'Robot' }));
    expect(again.row.status).toBe('error');
    expect(again.summary.canImport).toBe(false);
  });

  it('refuses to fix a cell in a column the file does not have, or a row that is not there', async () => {
    const o = await officer();
    const d = await draft(o, good(2));
    expect(code(await call('PATCH', `${IMP}/drafts/${d.id}/rows/2`, o, { field: 'aadhaar', value: '123412341234' }))).toBe('COLUMN_MISSING');
    expect(code(await call('PATCH', `${IMP}/drafts/${d.id}/rows/99`, o, { field: 'dob', value: '1/1/2016' }))).toBe('NOT_FOUND');
    expect(code(await call('PATCH', `${IMP}/drafts/${d.id}/rows/1`, o, { field: 'dob', value: '1/1/2016' }))).toBe('NOT_FOUND');
  });

  it('turns inline fixing off above 50 error rows and gives the error file', async () => {
    const o = await officer();
    const rows = [...good(3), ...Array.from({ length: 51 }, (_, i) => row(`Bad${alpha(i)}`, 'Kothari', 'not a date', 'Male', '6', 'A', 'Rajan'))];
    const d = await draft(o, rows);
    const c = await check(o, d.id);
    expect(c.summary.errors).toBe(51);
    expect(c.summary.inlineFix).toBe(false);
    expect(c.summary.importReason).toBe('More than 50 rows have errors. Download the error file, fix it and upload again.');
    const patch = await call('PATCH', `${IMP}/drafts/${d.id}/rows/6`, o, { field: 'dob', value: '14/08/2016' });
    expect(code(patch)).toBe('INLINE_OFF');
    expect(code(await call('DELETE', `${IMP}/drafts/${d.id}/rows/6`, o))).toBe('INLINE_OFF');
    const file = ok<ErrorFileDto>(await call('GET', `${IMP}/drafts/${d.id}/error-file`, o));
    expect(file.fileName).toBe('students-errors.csv');
    const lines = file.csv.trim().split('\n');
    expect(lines[0]).toBe([...HEAD, 'Problem'].join(','));
    expect(lines.length).toBe(1 + 54);
    expect(lines[1]?.endsWith(',')).toBe(true);
    expect(lines[5]).toContain('Date of birth must look like 14/08/2014 or 2014-08-14');
  });

  it('allows exactly 50 error rows on screen', async () => {
    const o = await officer();
    const rows = Array.from({ length: 50 }, (_, i) => row(`Bad${alpha(i)}`, 'Kothari', 'x', 'Male', '6', 'A', 'Rajan'));
    const d = await draft(o, rows);
    const c = await check(o, d.id);
    expect(c.summary.errors).toBe(50);
    expect(c.summary.inlineFix).toBe(true);
    expect(c.rows.length).toBe(50);
  });

  it('leaves a row out of the file without changing the numbers of the others', async () => {
    const o = await officer();
    const d = await draft(o, [...good(2), row('Left', 'Out', 'x', 'M', '6', 'A', 'G')]);
    const out = ok<FixCellDto>(await call('DELETE', `${IMP}/drafts/${d.id}/rows/4`, o));
    expect(out.summary.total).toBe(2);
    expect(out.summary.canImport).toBe(true);
    const c = await check(o, d.id, '?filter=all');
    expect(c.rows.map((r) => r.row)).toEqual([2, 3]);
  });

  it('protects the draft: only the owner of the draft or the Principal can fix it', async () => {
    const p = await principal();
    const o = await officer();
    const d = await draft(p, [...good(1), row('', 'X', '1/1/2016', 'M', '6', 'A', 'G')]);
    expect(code(await call('PATCH', `${IMP}/drafts/${d.id}/rows/3`, o, { field: 'firstName', value: 'Zed' }))).toBe('DRAFT_NOT_YOURS');
  });
});

describe('import: sensitive columns and consent', () => {
  const head = [...HEAD, 'Aadhaar', 'Category', 'Religion', 'APAAR ID'];
  const withSensitive = (): string[][] => [
    [...row('Sens', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan'), '1234 5678 9012', 'obc', 'Hindu', '123456789012'],
    [...row('Sensb', 'Kothari', '14/08/2014', 'Female', '8', 'B', 'Rajan'), '', 'General', '', ''],
  ];

  it('needs the confirmation before Import and asks again if the columns change', async () => {
    const o = await officer();
    const d = await draft(o, withSensitive(), head);
    expect(d.needsConsent).toBe(true);
    const c = await check(o, d.id);
    expect(c.summary.errors).toBe(0);
    expect(c.summary.needsConsent).toBe(true);
    expect(c.summary.canImport).toBe(false);
    expect(c.summary.importReason).toBe('Confirm that signed consent forms are held for every row.');
    expect(code(await commit(o, d.id))).toBe('CONSENT_NEEDED');
    const confirmed = ok<ImportDraftDto>(await call('POST', `${IMP}/drafts/${d.id}/consent`, o, { confirmed: true }));
    expect(confirmed.consentConfirmedBy).toBe('Rohan Patel');
    expect((await check(o, d.id)).summary.canImport).toBe(true);
    // a new mapping needs the confirmation again
    ok(await call('PUT', `${IMP}/drafts/${d.id}/mapping`, o, { mapping: confirmed.mapping }));
    expect((await check(o, d.id)).summary.canImport).toBe(false);
    const off = ok<ImportDraftDto>(await call('POST', `${IMP}/drafts/${d.id}/consent`, o, { confirmed: false }));
    expect(off.consentConfirmed).toBe(false);
  });

  it('needs no confirmation when the sensitive columns are empty or absent', async () => {
    const o = await officer();
    const d = await draft(o, [[...row('Plain', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan'), '', '', '', '']], head);
    expect(d.needsConsent).toBe(false);
    expect((await check(o, d.id)).summary.canImport).toBe(true);
  });

  it('checks the sensitive values', async () => {
    const o = await officer();
    const d = await draft(o, [[...row('Sens', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan'), '1234', 'Martian', 'Hindu', '12']], head);
    const c = await check(o, d.id);
    expect(c.rows[0]?.problems.map((p) => p.message)).toEqual(['Category must be General, OBC, SC, ST, EWS', 'Aadhaar has 12 digits', 'APAAR ID has 12 digits']);
  });

  it('records one consent per purpose, keeps only the last 4 of the Aadhaar and clears the full number from the file', async () => {
    const o = await officer();
    const d = await draft(o, withSensitive(), head);
    ok(await call('POST', `${IMP}/drafts/${d.id}/consent`, o, { confirmed: true }));
    ok<ImportResultDto>(await commit(o, d.id));
    const db = getDb();
    const s = db.students.find((x) => x.firstName === 'Sens')!;
    expect(s.aadhaarLast4).toBe('9012');
    expect(s.category).toBe('OBC');
    expect(s.religion).toBe('Hindu');
    expect(s.apaarId).toBe('123456789012');
    expect(s.apaarStatus).toBe('generated');
    const consents = db.studentConsents.filter((c) => c.studentId === s.id);
    expect(consents.map((c) => c.purpose).sort()).toEqual(['aadhaar', 'apaar', 'category', 'religion']);
    expect(consents.every((c) => c.method === 'signed_form' && c.wordingVersion === '1.0 (draft)' && c.recordedBy === 'Rohan Patel')).toBe(true);
    const s2 = db.students.find((x) => x.firstName === 'Sensb')!;
    expect(db.studentConsents.filter((c) => c.studentId === s2.id).map((c) => c.purpose)).toEqual(['category']);
    const job = db.importJobs.find((j) => j.id === d.id)!;
    expect(JSON.stringify(job.rows)).not.toContain('123456789012'.slice(0, 8) + '9012');
    expect(JSON.stringify(job.rows)).not.toContain('1234 5678 9012');
  });
});

describe('import: committing', () => {
  it('creates students, families, guardians and enrolments together and keeps the counts true', async () => {
    const o = await officer();
    const db = getDb();
    const before = { students: bopStudents().length, families: db.families.length, guardians: db.guardians.length, enrolments: db.enrolments.length, school: db.schools.find((s) => s.id === 'sch_bop')!.counts.students };
    const d = await draft(o, good(6));
    const r = ok<ImportResultDto>(await commit(o, d.id));
    expect(r.imported).toBe(6);
    expect(r.linked).toBe(0);
    expect(r.message).toBe('6 students imported. 0 linked to existing families.');
    expect(bopStudents().length).toBe(before.students + 6);
    expect(db.families.length).toBe(before.families + 6);
    expect(db.guardians.length).toBe(before.guardians + 6);
    expect(db.enrolments.length).toBe(before.enrolments + 6);
    expect(db.schools.find((s) => s.id === 'sch_bop')!.counts.students).toBe(before.school + 6);
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const cls = db.classes.find((c) => c.yearId === y.id && c.key === '6')!;
    const div = db.divisions.find((x) => x.classId === cls.id && x.name === 'A')!;
    expect(div.enrolled).toBe(20 + 6);
    const s = db.students.find((x) => x.firstName === 'Mituldoes-not-exist') ?? db.students.find((x) => x.importJobId === d.id)!;
    const en = db.enrolments.find((e) => e.studentId === s.id)!;
    expect(en.yearId).toBe(y.id);
    expect(en.classId).toBe(cls.id);
    expect(en.divisionId).toBe(div.id);
    expect(en.status).toBe('active');
    expect(s.medium).toBe(cls.medium);
    expect(s.status).toBe('active');
    expect(s.nationality).toBe('Indian');
    const job = db.importJobs.find((j) => j.id === d.id)!;
    expect(job).toMatchObject({ status: 'imported', imported: 6, linkedToFamilies: 0 });
    expect(job.createdStudentIds.length).toBe(6);
    expect(job.createdFamilyIds.length).toBe(6);
    expect(job.expiresAt).toBeUndefined();
    // the draft is closed: the school can start another
    expect(ok<ImportStateDto>(await call('GET', IMP, o)).draft).toBeNull();
    expect(db.events.some((e) => e.type === 'student_import_finished' && e.detail.includes('6 students imported'))).toBe(true);
  });

  it('gives admission numbers that continue the school sequence and are unique, even with typed ones in the file', async () => {
    const o = await officer();
    const db = getDb();
    const year = new Date().getFullYear();
    const top = Math.max(...bopStudents().filter((s) => s.admissionNo.startsWith(`BOP/${year}/`)).map((s) => Number(s.admissionNo.split('/')[2])));
    const head = [...HEAD, 'Admission number'];
    const rows = [[...row('Typed', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), `BOP/${year}/${String(top + 2).padStart(4, '0')}`], [...row('Auto', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), ''], [...row('Autob', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), '']];
    const d = await draft(o, rows, head);
    ok(await commit(o, d.id));
    const made = db.students.filter((s) => s.importJobId === d.id).map((s) => s.admissionNo);
    expect(made).toContain(`BOP/${year}/${String(top + 2).padStart(4, '0')}`);
    expect(new Set(made).size).toBe(3);
    // the typed number was reserved, so the generated ones go after it
    expect(made.filter((n) => n !== `BOP/${year}/${String(top + 2).padStart(4, '0')}`).sort()).toEqual([`BOP/${year}/${String(top + 3).padStart(4, '0')}`, `BOP/${year}/${String(top + 4).padStart(4, '0')}`]);
    expect(new Set(bopStudents().map((s) => s.admissionNo)).size).toBe(bopStudents().length);
  });

  it('links a student to the family that owns the mobile and counts the link', async () => {
    const o = await officer();
    const db = getDb();
    const g = db.guardians.find((x) => db.families.some((f) => f.id === x.familyId && f.schoolId === 'sch_bop'))!;
    const guardians = db.guardians.length;
    const d = await draft(o, [row('Sib', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan', g.mobile), row('Fresh', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'Rajan')]);
    const r = ok<ImportResultDto>(await commit(o, d.id));
    expect(r).toMatchObject({ imported: 2, linked: 1 });
    const sib = db.students.find((s) => s.importJobId === d.id && s.firstName === 'Sib')!;
    expect(sib.familyId).toBe(g.familyId);
    expect(db.guardians.length).toBe(guardians + 1); // no second guardian for the shared mobile
    expect(db.importJobs.find((j) => j.id === d.id)!.createdFamilyIds.length).toBe(1);
  });

  it('puts two students with one new mobile in one new family without counting a link', async () => {
    const o = await officer();
    const d = await draft(o, [row('One', 'Solanki', '14/08/2016', 'Male', '6', 'A', 'Dilip', '9876533333'), row('Two', 'Solanki', '14/08/2014', 'Female', '8', 'A', 'Dilip', '9876533333')]);
    const r = ok<ImportResultDto>(await commit(o, d.id));
    expect(r.linked).toBe(0);
    const made = getDb().students.filter((s) => s.importJobId === d.id);
    expect(made[0]?.familyId).toBe(made[1]?.familyId);
  });

  it('numbers joiners at the end of a numbered division and by the school rule in a division with no numbers', async () => {
    const o = await officer();
    const db = getDb();
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const cls = (k: string) => db.classes.find((c) => c.yearId === y.id && c.key === k)!;
    const a6 = db.divisions.find((d) => d.classId === cls('6').id && d.name === 'A')!;
    const b8 = db.divisions.find((d) => d.classId === cls('8').id && d.name === 'B')!;
    for (const e of db.enrolments) if (e.divisionId === b8.id) delete e.roll;
    const rows = [row('Zed', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), row('Yan', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), row('Aaa', 'Kothari', '14/08/2014', 'Male', '8', 'B', 'R')];
    const d = await draft(o, rows);
    ok(await commit(o, d.id));
    const rollOf = (name: string) => db.enrolments.find((e) => e.studentId === db.students.find((s) => s.firstName === name && s.importJobId === d.id)!.id)!.roll;
    expect(rollOf('Zed')).toBe(21);
    expect(rollOf('Yan')).toBe(22);
    // the others of 6-A are untouched
    expect(db.enrolments.filter((e) => e.divisionId === a6.id && e.status === 'active').map((e) => e.roll).sort((x, y2) => (x ?? 0) - (y2 ?? 0))).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    // 8-B had no numbers: the school rule (first name) numbers everyone, so Aaa is first
    expect(rollOf('Aaa')).toBe(1);
    const all = db.enrolments.filter((e) => e.divisionId === b8.id && (e.status === 'active' || e.status === 'detained'));
    expect(all.map((e) => e.roll).sort((x, y2) => (x ?? 0) - (y2 ?? 0))).toEqual(all.map((_, i) => i + 1));
    expect(db.events.some((e) => e.type === 'roll_list_ready' && e.detail.includes('8-B'))).toBe(true);
  });

  it('joins a locked division at the end without renumbering it', async () => {
    const o = await officer();
    const db = getDb();
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const c9 = db.classes.find((c) => c.yearId === y.id && c.key === '9')!;
    const a9 = db.divisions.find((d) => d.classId === c9.id && d.name === 'A')!;
    const before = db.enrolments.filter((e) => e.divisionId === a9.id).map((e) => [e.id, e.roll]);
    const d = await draft(o, [row('Late', 'Kothari', '14/08/2011', 'Male', '9', 'A', 'R')]);
    ok(await commit(o, d.id));
    for (const [id, roll] of before) expect(db.enrolments.find((e) => e.id === id)!.roll).toBe(roll);
    const mine = db.enrolments.find((e) => e.studentId === db.students.find((s) => s.importJobId === d.id)!.id)!;
    expect(mine.roll).toBe(db.enrolments.filter((e) => e.divisionId === a9.id).length);
    expect(db.divisionRolls.find((r) => r.divisionId === a9.id)?.locked).toBe(true);
  });

  it('leaves students without a division when the file has no division column and counts them as unplaced', async () => {
    const o = await officer();
    const head = ['First name', 'Surname', 'Date of birth', 'Gender', 'Class', 'Guardian name', 'Guardian mobile'];
    const d = await draft(o, [['Nodiv', 'Kothari', '14/08/2016', 'Male', '6', 'Rajan', nextPhone()]], head);
    ok(await commit(o, d.id));
    const s = getDb().students.find((x) => x.importJobId === d.id)!;
    expect(getDb().enrolments.find((e) => e.studentId === s.id)!.divisionId).toBeUndefined();
    const p = await principal();
    const year = getDb().academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const o2 = ok<{ unplaced: number }>(await call('GET', `${SCHOOL}/years/${year.id}/placement`, p));
    expect(o2.unplaced).toBe(7);
  });

  it('reads an elective choice from its column', async () => {
    const o = await officer();
    const db = getDb();
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const group = db.electiveGroups.find((g) => g.yearId === y.id && g.subjectIds.length > 0)!;
    const cls = db.classes.find((c) => c.id === group.classId)!;
    const division = db.divisions.find((d) => d.classId === cls.id && (d.stream ?? '') === group.stream)!;
    const subject = db.subjects.find((s) => s.id === group.subjectIds[0])!;
    const head = [...HEAD, 'Elective choice'];
    const bad = await draft(o, [[...row('Elec', 'Kothari', '12/08/2010', 'Male', cls.key, division.name, 'R'), 'Underwater basket weaving']], head);
    expect((await check(o, bad.id)).rows[0]?.problems[0]?.message).toContain('is not an elective of');
    ok(await call('DELETE', `${IMP}/drafts/${bad.id}`, o));
    const d = await draft(o, [[...row('Elec', 'Kothari', '12/08/2010', 'Male', cls.key, division.name, 'R'), subject.name]], head);
    ok(await commit(o, d.id));
    const s = db.students.find((x) => x.importJobId === d.id)!;
    expect(db.subjectChoices.find((c) => c.studentId === s.id)).toMatchObject({ groupId: group.id, subjectIds: [subject.id], yearId: y.id });
  });

  it('refuses to import while rows have errors', async () => {
    const o = await officer();
    const d = await draft(o, [...good(2), row('', 'X', '1/1/2016', 'M', '6', 'A', 'G')]);
    const r = await commit(o, d.id);
    expect(code(r)).toBe('HAS_ERRORS');
    expect(message(r)).toBe('1 row has errors. Fix them to import.');
    expect(bopStudents().length).toBe(BOP_COUNT);
  });

  it('saves nothing when something fails half way, and says so', async () => {
    const o = await officer();
    const db = getDb();
    const before = { students: db.students.length, families: db.families.length, guardians: db.guardians.length, enrolments: db.enrolments.length, consents: db.studentConsents.length, school: db.schools.find((s) => s.id === 'sch_bop')!.counts.students };
    const d = await draft(o, good(8));
    importFault.afterStudents = 4;
    const r = await commit(o, d.id);
    expect(code(r)).toBe('IMPORT_FAILED');
    expect(message(r)).toBe('The import failed. Nothing was saved.');
    expect({ students: db.students.length, families: db.families.length, guardians: db.guardians.length, enrolments: db.enrolments.length, consents: db.studentConsents.length, school: db.schools.find((s) => s.id === 'sch_bop')!.counts.students }).toEqual(before);
    const job = db.importJobs.find((j) => j.id === d.id)!;
    expect(job.status).toBe('failed');
    expect(job.failReason).toBeTruthy();
    const h = ok<ImportHistoryDto>(await call('GET', `${SCHOOL}/students/imports`, o));
    expect(h.jobs[0]).toMatchObject({ status: 'failed', imported: null });
    expect(h.jobs[0]?.rollBack.allowed).toBe(false);
    // the school can start a new import
    await draft(o, good(1));
  });

  it('refuses in a frozen school and when the school has no Current year', async () => {
    const o = await officer();
    const d = await draft(o, good(1));
    const db = getDb();
    db.schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await commit(o, d.id))).toBe('SCHOOL_SUSPENDED');
    expect(ok<ImportStateDto>(await call('GET', IMP, o)).readOnlyReason).toBe('This school is suspended. Contact Campusly support.');
    db.schools.find((s) => s.id === 'sch_bop')!.status = 'live';
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    y.status = 'closed';
    expect(code(await commit(o, d.id))).toBe('NO_CURRENT_YEAR');
    expect(ok<ImportStateDto>(await call('GET', IMP, o)).readOnlyReason).toBe('Make an academic year Current before importing students.');
  });
});

describe('import: history and roll back', () => {
  async function imported(t: string, rows = good(4)): Promise<string> {
    const d = await draft(t, rows);
    ok(await commit(t, d.id));
    return d.id;
  }

  it('lists drafts, imports and failures, newest first, with who and when', async () => {
    const o = await officer();
    const first = await imported(o);
    const second = await draft(o, good(2), HEAD, 'second.csv');
    const h = ok<ImportHistoryDto>(await call('GET', `${SCHOOL}/students/imports`, o));
    expect(h.jobs.map((j) => j.id)).toEqual([second.id, first]);
    expect(h.jobs[0]).toMatchObject({ status: 'draft', fileName: 'second.csv', rows: 2, runBy: 'Rohan Patel', canContinue: true, type: 'students' });
    expect(h.jobs[0]?.expiresAt).toBeGreaterThan(Date.now());
    expect(h.jobs[1]).toMatchObject({ status: 'imported', imported: 4, linked: 0, rows: 4 });
    expect(h.jobs[1]?.rollBack).toMatchObject({ allowed: true, reason: null });
    expect(h.jobs[1]?.rollBack.until).toBeGreaterThan(Date.now());
    expect(h.can.import).toBe(true);
    const view = ok<ImportHistoryDto>(await call('GET', `${SCHOOL}/students/imports`, await vice()));
    expect(view.can.import).toBe(false);
    expect(view.jobs[1]?.rollBack.allowed).toBe(false);
    expect(code(await call('GET', `${SCHOOL}/students/imports`, await teacher()))).toBe('NOT_ALLOWED');
  });

  it('rolls an import back within 24 hours: students, families, guardians, enrolments and consents go', async () => {
    const o = await officer();
    const db = getDb();
    const before = { students: db.students.length, families: db.families.length, guardians: db.guardians.length, enrolments: db.enrolments.length, school: db.schools.find((s) => s.id === 'sch_bop')!.counts.students };
    const id = await imported(o);
    const r = ok<RollBackResultDto>(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o));
    expect(r.removed).toBe(4);
    expect(r.message).toBe('4 students were removed. students.csv is rolled back.');
    expect({ students: db.students.length, families: db.families.length, guardians: db.guardians.length, enrolments: db.enrolments.length, school: db.schools.find((s) => s.id === 'sch_bop')!.counts.students }).toEqual(before);
    const job = db.importJobs.find((j) => j.id === id)!;
    expect(job).toMatchObject({ status: 'rolled_back', rolledBackBy: 'Rohan Patel' });
    expect(job.rolledBackAt).toBeGreaterThan(0);
    const y = db.academicYears.find((x) => x.schoolId === 'sch_bop' && x.status === 'current')!;
    const cls = db.classes.find((c) => c.yearId === y.id && c.key === '6')!;
    expect(db.divisions.find((d) => d.classId === cls.id && d.name === 'A')!.enrolled).toBe(20);
    expect(code(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o))).toBe('CANNOT_ROLL_BACK');
  });

  it('never reuses an admission number of a rolled back import', async () => {
    const o = await officer();
    const db = getDb();
    const id = await imported(o, good(3));
    const used = db.students.filter((s) => s.importJobId === id).map((s) => s.admissionNo);
    ok(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o));
    expect(db.importJobs.find((j) => j.id === id)!.retiredAdmissionNos).toEqual(used);
    const id2 = await imported(o, good(3));
    const again = db.students.filter((s) => s.importJobId === id2).map((s) => s.admissionNo);
    expect(again.some((n) => used.includes(n))).toBe(false);
    // and a typed number from the rolled back set is not accepted again
    const head = [...HEAD, 'Admission number'];
    const d = await draft(o, [[...row('Again', 'Kothari', '14/08/2016', 'Male', '6', 'A', 'R'), used[0]!]], head);
    expect((await check(o, d.id)).rows[0]?.problems[0]?.message).toContain('is already used');
  });

  it('refuses after 24 hours, with the reason', async () => {
    const o = await officer();
    const id = await imported(o);
    getDb().importJobs.find((j) => j.id === id)!.finishedAt = Date.now() - 25 * 3_600_000;
    const r = await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o);
    expect(code(r)).toBe('CANNOT_ROLL_BACK');
    expect(message(r)).toBe('This import cannot be rolled back because it finished more than 24 hours ago.');
    const h = ok<ImportHistoryDto>(await call('GET', `${SCHOOL}/students/imports`, o));
    expect(h.jobs[0]?.rollBack).toMatchObject({ allowed: false, reason: 'it finished more than 24 hours ago' });
  });

  it('refuses when a student of the import has been changed since', async () => {
    const o = await officer();
    const id = await imported(o);
    const s = getDb().students.find((x) => x.importJobId === id)!;
    s.status = 'left';
    const r = await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o);
    expect(code(r)).toBe('CANNOT_ROLL_BACK');
    expect(message(r)).toContain('1 of its students has been changed since');
    s.status = 'active';
    getDb().studentCorrections.push({ id: 'crq_x', schoolId: 'sch_bop', studentId: s.id, field: 'dob', oldValue: s.dob, newValue: '2015-01-01', reason: 'Birth certificate differs', documentName: 'x.pdf', status: 'pending', raisedByPersonId: 'per_rohan', raisedBy: 'Rohan Patel', raisedAt: Date.now() });
    expect(message(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o))).toContain('has been changed since');
  });

  it('keeps a family that gained another student after the import', async () => {
    const o = await officer();
    const db = getDb();
    const id = await imported(o, good(1));
    const s = db.students.find((x) => x.importJobId === id)!;
    const extra = { ...db.students.find((x) => x.schoolId === 'sch_bop' && x.importJobId === undefined)!, id: 'stu_extra', familyId: s.familyId, admissionNo: 'BOP/2026/9999' };
    db.students.push(extra);
    ok(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, o));
    expect(db.families.some((f) => f.id === s.familyId)).toBe(true);
    expect(db.guardians.some((g) => g.familyId === s.familyId)).toBe(true);
    expect(db.students.some((x) => x.id === s.id)).toBe(false);
  });

  it('allows only the Principal and the Administrative Officer to roll back', async () => {
    const o = await officer();
    const id = await imported(o);
    for (const who of [await vice(), await coordinator(), await teacher()]) expect(['NOT_ALLOWED']).toContain(code(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, who)));
    expect(code(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, await owner()))).toBe('READ_ONLY');
    expect(code(await call('POST', `${SCHOOL}/students/imports/${id}/rollback`, await principal()))).toBe('OK');
  });

  it('does not roll back a draft or an import of another school', async () => {
    const o = await officer();
    const d = await draft(o, good(1));
    expect(code(await call('POST', `${SCHOOL}/students/imports/${d.id}/rollback`, o))).toBe('CANNOT_ROLL_BACK');
    const sat = await signIn('9825030007', (w) => w.roleKey === 'principal');
    expect(code(await call('POST', `/schools/sch_sat/students/imports/${d.id}/rollback`, sat))).toBe('NOT_FOUND');
  });
});

describe('photos', () => {
  const ph = () => bopStudents().slice(0, 6).map((s) => ({ ...s, key: s.admissionNo }));
  const files = (list: { name: string; size: number }[], replaceExisting = true) => ({ zipName: 'class-6-photos.zip', files: list, replaceExisting });
  const URL = `${SCHOOL}/students/photos`;

  it('matches file names to admission numbers however the slashes are written', async () => {
    const o = await officer();
    const [a, b, c] = ph();
    const preview = ok<PhotoPreviewDto>(
      await call('POST', `${URL}/check`, o, files([
        { name: `${a!.admissionNo.replace(/\W/g, '')}.jpg`, size: 1000 },
        { name: `photos/${b!.admissionNo.replace(/\//g, '-').toLowerCase()}.PNG`, size: 2000 },
        { name: `${c!.admissionNo.replace(/\//g, '_')}.jpeg`, size: 3000 },
      ])),
    );
    expect(preview.matched.map((m) => m.admissionNo)).toEqual([a!.admissionNo, b!.admissionNo, c!.admissionNo]);
    expect(preview.matched[1]?.fileName).toBe(`${b!.admissionNo.replace(/\//g, '-').toLowerCase()}.PNG`);
    expect(preview.notMatched).toEqual([]);
    expect(preview.rejected).toEqual([]);
    expect(preview.matched[0]?.studentName).toBeTruthy();
    expect(preview.matched[0]?.className).toMatch(/^\w/);
  });

  it('separates not matched from rejected (type, size, empty, repeated) and skips folders and Mac files', async () => {
    const o = await officer();
    const [a, b] = ph();
    const key = (n: string) => n.replace(/\W/g, '');
    const preview = ok<PhotoPreviewDto>(
      await call('POST', `${URL}/check`, o, files([
        { name: `${key(a!.admissionNo)}.jpg`, size: 1000 },
        { name: `${key(a!.admissionNo)}-second.jpg`, size: 1000 },
        { name: 'XYZ-2026-0001.jpg', size: 1000 },
        { name: `${key(b!.admissionNo)}.gif`, size: 1000 },
        { name: `${key(b!.admissionNo)}.png`, size: 2 * 1024 * 1024 + 1 },
        { name: 'empty.jpg', size: 0 },
        { name: 'folder/', size: 0 },
        { name: '__MACOSX/._x.jpg', size: 10 },
        { name: '.hidden.jpg', size: 10 },
      ])),
    );
    expect(preview.matched.length).toBe(1);
    expect(preview.notMatched.map((n) => n.fileName)).toEqual([`${key(a!.admissionNo)}-second.jpg`, 'XYZ-2026-0001.jpg']);
    expect(preview.rejected.map((r) => r.reason)).toEqual(['Photos are JPG or PNG, up to 2 MB.', 'This photo is larger than 2 MB.', 'The file is empty.']);
  });

  it('adds photos, replaces by default and keeps the existing one when asked, and lists who is still without', async () => {
    const o = await officer();
    const db = getDb();
    const withPhoto = bopStudents().find((s) => s.photoName)!;
    const without = bopStudents().find((s) => !s.photoName)!;
    const list = [
      { name: `${without.admissionNo.replace(/\W/g, '')}.jpg`, size: 5000 },
      { name: `${withPhoto.admissionNo.replace(/\W/g, '')}.png`, size: 5000 },
    ];
    const keep = ok<PhotoPreviewDto>(await call('POST', `${URL}/check`, o, files(list, false)));
    expect(keep.matched.map((m) => m.action)).toEqual(['add', 'keep']);
    const replace = ok<PhotoPreviewDto>(await call('POST', `${URL}/check`, o, files(list, true)));
    expect(replace.matched.map((m) => m.action)).toEqual(['add', 'replace']);
    const stillBefore = replace.withoutPhoto.length;
    // a preview saves nothing
    expect(db.students.find((s) => s.id === without.id)!.photoName).toBeUndefined();
    const res = ok<PhotoResultDto>(await call('POST', URL, o, files(list, true)));
    expect(res).toMatchObject({ added: 1, replaced: 1, kept: 0, notMatched: 0, rejected: 0, message: '2 photos added' });
    expect(db.students.find((s) => s.id === without.id)!.photoName).toBe(`${without.admissionNo.replace(/\W/g, '')}.jpg`);
    expect(db.students.find((s) => s.id === withPhoto.id)!.photoName).toBe(`${withPhoto.admissionNo.replace(/\W/g, '')}.png`);
    expect(res.withoutPhoto.length).toBe(stillBefore);
    expect(res.withoutPhoto.some((w) => w.admissionNo === without.admissionNo)).toBe(false);
    // keep: the old photo stays
    const second = bopStudents().find((s) => s.photoName && s.id !== withPhoto.id)!;
    const was = second.photoName;
    const kept = ok<PhotoResultDto>(await call('POST', URL, o, files([{ name: `${second.admissionNo.replace(/\W/g, '')}.jpg`, size: 100 }], false)));
    expect(kept).toMatchObject({ added: 0, replaced: 0, kept: 1, message: '0 photos added' });
    expect(db.students.find((s) => s.id === second.id)!.photoName).toBe(was);
  });

  it('writes the upload into the import history as a photo job that cannot be rolled back', async () => {
    const o = await officer();
    const s = bopStudents().find((x) => !x.photoName)!;
    const res = ok<PhotoResultDto>(await call('POST', URL, o, files([{ name: `${s.admissionNo.replace(/\W/g, '')}.jpg`, size: 100 }])));
    const h = ok<ImportHistoryDto>(await call('GET', `${SCHOOL}/students/imports`, o));
    const job = h.jobs.find((j) => j.id === res.jobId)!;
    expect(job).toMatchObject({ type: 'photos', status: 'imported', fileName: 'class-6-photos.zip', imported: 1 });
    expect(job.rollBack.allowed).toBe(false);
    expect(job.rollBack.reason).toContain('photo upload cannot be undone');
    expect(code(await call('POST', `${SCHOOL}/students/imports/${res.jobId}/rollback`, o))).toBe('CANNOT_ROLL_BACK');
  });

  it('is for the Principal and the Administrative Officer; others are read only', async () => {
    const body = files([{ name: 'a.jpg', size: 100 }]);
    expect(code(await call('POST', `${URL}/check`, await principal(), body))).toBe('OK');
    for (const who of [await vice(), await counsellor(), await teacher()]) expect(code(await call('POST', `${URL}/check`, who, body))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', URL, await owner(), body))).toBe('READ_ONLY');
    expect(code(await call('POST', URL, await officer(), { zipName: 'a.zip', files: [], replaceExisting: true }))).toBe('VALIDATION_ERROR');
  });

  it('does not match a student of another school', async () => {
    const o = await officer();
    const sat = getDb().students.find((s) => s.schoolId === 'sch_sat')!;
    const preview = ok<PhotoPreviewDto>(await call('POST', `${URL}/check`, o, files([{ name: `${sat.admissionNo.replace(/\W/g, '')}.jpg`, size: 100 }])));
    // the demo schools use the same number formats, so only a number that exists in Bopal can match
    const inBopal = bopStudents().some((s) => s.admissionNo.replace(/\W/g, '').toLowerCase() === sat.admissionNo.replace(/\W/g, '').toLowerCase());
    expect(preview.matched.length).toBe(inBopal ? 1 : 0);
    if (!inBopal) expect(preview.notMatched.length).toBe(1);
  });
});

describe('import fields', () => {
  it('lists the required fields of the brief', () => {
    expect(IMPORT_FIELDS.filter((f) => f.required).map((f) => f.key)).toEqual(['firstName', 'lastName', 'dob', 'gender', 'class', 'guardianName', 'guardianMobile']);
  });
});
