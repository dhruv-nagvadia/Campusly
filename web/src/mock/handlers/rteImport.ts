import type { RteCheckDto, RteImportResultDto, RteImportRowDto, RteImportStateDto } from '@/api/dto/enquiries';
import { RTE_IMPORT_FIELDS, type RteImportKey } from '@/domain/admissions';
import { RTE_NO_SEAT, RTE_IMPORT_MAX_ROWS } from '@/domain/enquiries';
import { CLASS_LABELS } from '@/domain/school';
import { id } from '@/lib/ids';
import { MOBILE_ERROR, normalizeMobile } from '@/lib/validation';
import { rteCheckSchema, YEAR_REQUIRED } from '@/lib/validationEnquiries';
import { admissionAccess, admissionReason, createApplication, findOpenApplication, isOpenApplication, requireAdmission, seatsOf, settingsOf, type AdmissionAcc } from '../admissionService';
import type { AdmissionSettingsRecord, ApplicationRecord, RteImportRecord, SchoolRecord } from '../db';
import { importGender, isBlankRow, parseImportDate } from '../importService';
import { badRequest, forbidden } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { NO_ADMISSION_VIEW } from './enquiries';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 10 (C): RTE list import (screen 15). The file is read in the browser; the check and the import send its rows and the column
 * mapping. Rows become applications with quota RTE, no registration fee and no test. Nothing is saved unless every row is clean.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C.
 */

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  a: AdmissionAcc;
  st: AdmissionSettingsRecord;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return { c, s, a: admissionAccess(c, s), st: settingsOf(c.db, s) };
}

const REQUIRED_KEYS = RTE_IMPORT_FIELDS.filter((f) => f.required).map((f) => f.key);
const labelOf = (k: RteImportKey): string => RTE_IMPORT_FIELDS.find((f) => f.key === k)?.label ?? k;

/** RTE applications that already hold a place in the entry class: every one that is not rejected, withdrawn or expired. */
const takenRte = (x: Ctx): ApplicationRecord[] =>
  x.c.db.applications.filter((p) => p.schoolId === x.s.id && p.yearId === x.st.yearId && p.quota === 'rte' && p.classKey === x.st.rteClass && (isOpenApplication(p) || p.stage === 'admitted'));

/** Why an import cannot start, or null. */
function importReason(x: Ctx): string | null {
  const base = admissionReason(x.c, x.s, x.a.rteImport);
  if (base) return base;
  const year = x.c.db.academicYears.find((y) => y.id === x.st.yearId);
  if (!year) return `${YEAR_REQUIRED} in Admission settings first.`;
  if (!x.st.rteClass) return 'Set the RTE entry class in Admission settings first.';
  if (!x.c.db.classes.some((k) => k.yearId === year.id && k.key === x.st.rteClass)) return `No classes in ${year.name} yet.`;
  if (seatsOf(x.c.db, x.s, x.st, x.st.rteClass, x.c.today).rteReserved === 0) return 'No RTE seats are reserved. Check the RTE percent in Admission settings.';
  return null;
}

function seatNumbers(x: Ctx): { reserved: number; taken: number; left: number } {
  if (!x.st.rteClass) return { reserved: 0, taken: 0, left: 0 };
  const reserved = seatsOf(x.c.db, x.s, x.st, x.st.rteClass, x.c.today).rteReserved;
  const taken = takenRte(x).length;
  return { reserved, taken, left: Math.max(0, reserved - taken) };
}

route('GET', '/schools/:id/admissions/rte-import', (ctx) => {
  const x = open(ctx);
  if (!x.a.view) throw forbidden('NOT_ALLOWED', NO_ADMISSION_VIEW);
  const year = x.c.db.academicYears.find((y) => y.id === x.st.yearId);
  const history = x.c.db.rteImports.filter((r) => r.schoolId === x.s.id).sort((p, q) => q.importedAt - p.importedAt);
  const reason = importReason(x);
  const dto: RteImportStateDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: year ? { id: year.id, name: year.name } : null,
    rteClass: x.st.rteClass ? { key: x.st.rteClass, label: CLASS_LABELS[x.st.rteClass] } : null,
    seats: seatNumbers(x),
    history: history.map((r) => ({ id: r.id, round: r.round, fileName: r.fileName, rowCount: r.rowCount, added: r.added, skipped: r.skipped, importedBy: r.importedBy, importedAt: r.importedAt })),
    nextRound: history.reduce((n, r) => Math.max(n, r.round), 0) + 1,
    can: { import: reason === null },
    reason,
    readOnlyReason: admissionReason(x.c, x.s, x.a.rteImport),
  };
  return dto;
});

/* ---------- the check ---------- */

interface Parsed {
  row: number;
  firstName: string;
  lastName: string;
  dob: string;
  gender?: 'male' | 'female' | 'other';
  parentName?: string;
  mobile?: string;
  category?: string;
  allotmentNo?: string;
}

interface Checked {
  rows: RteImportRowDto[];
  parsed: Map<number, Parsed>;
  missing: RteImportKey[];
  fields: RteImportKey[];
  summary: RteCheckDto['summary'];
}

function validMapping(headers: string[], mapping: Record<string, number | null>): Partial<Record<RteImportKey, number>> {
  const out: Partial<Record<RteImportKey, number>> = {};
  const used = new Map<number, string>();
  const known = new Set<string>(RTE_IMPORT_FIELDS.map((f) => f.key));
  for (const k of Object.keys(mapping)) if (!known.has(k)) throw badRequest('FIELD_UNKNOWN', 'One of the fields is not known.');
  for (const f of RTE_IMPORT_FIELDS) {
    const col = mapping[f.key] ?? null;
    if (col === null) continue;
    if (col >= headers.length) throw fieldError(f.key, 'This column is not in the file', 'COLUMN_UNKNOWN');
    if (used.has(col)) throw fieldError(f.key, `This column is already used for ${used.get(col)}`, 'COLUMN_USED');
    used.set(col, f.label);
    out[f.key] = col;
  }
  return out;
}

function checkRows(x: Ctx, body: { headers: string[]; rows: string[][]; mapping: Record<string, number | null> }): Checked {
  const cols = validMapping(body.headers, body.mapping);
  const fields = RTE_IMPORT_FIELDS.map((f) => f.key).filter((k) => cols[k] !== undefined);
  const missing = REQUIRED_KEYS.filter((k) => cols[k] === undefined);
  const out: Checked = { rows: [], parsed: new Map(), missing, fields, summary: { toAdd: 0, duplicates: 0, errors: 0, total: 0, seatsLeft: seatNumbers(x).left } };
  if (missing.length > 0) return out;
  const yearId = x.st.yearId ?? '';
  const today = x.c.today;
  const seen = new Set<string>();
  let seats = out.summary.seatsLeft;
  body.rows.forEach((raw, index) => {
    if (isBlankRow(raw)) return;
    const row = index + 2;
    const cells: Partial<Record<RteImportKey, string>> = {};
    for (const k of fields) cells[k] = (raw[cols[k] as number] ?? '').trim();
    out.summary.total++;
    const result = (status: RteImportRowDto['status'], message: string | null): void => {
      out.rows.push({ row, cells, status, message });
      if (status === 'ok') out.summary.toAdd++;
      else if (status === 'duplicate') out.summary.duplicates++;
      else out.summary.errors++;
    };

    let first = cells.firstName ?? '';
    let last = cells.lastName ?? '';
    if (!first) return result('error', 'Child name is missing');
    if (cols.lastName === undefined && first.includes(' ')) {
      // one "name" column: the last word is the surname
      const parts = first.split(/\s+/);
      last = parts.pop() ?? '';
      first = parts.join(' ');
    }
    if (!last) last = '-';
    const dobRaw = cells.dob ?? '';
    if (!dobRaw) return result('error', 'Date of birth is missing');
    const dob = parseImportDate(dobRaw);
    if (!dob) return result('error', 'Date of birth is not a real date. Use dd/mm/yyyy');
    if (dob > today) return result('error', 'Date of birth is in the future');
    let gender: Parsed['gender'];
    if (cells.gender) {
      const g = importGender(cells.gender);
      if (!g) return result('error', 'Gender must be Male, Female or Other');
      gender = g;
    }
    let mobile: string | undefined;
    if (cells.mobile) {
      mobile = normalizeMobile(cells.mobile);
      if (!/^[6-9]\d{9}$/.test(mobile)) return result('error', MOBILE_ERROR);
    }
    const key = `${first.toLowerCase()}|${dob}`;
    if (seen.has(key)) return result('duplicate', 'The same child is in the file already');
    const open = yearId ? findOpenApplication(x.c.db, x.s.id, yearId, first, dob) : undefined;
    if (open) return result('duplicate', `An open application for this child exists (${open.number})`);
    seen.add(key);
    if (seats <= 0) return result('error', RTE_NO_SEAT);
    seats--;
    out.parsed.set(row, {
      row,
      firstName: first,
      lastName: last,
      dob,
      ...(gender ? { gender } : {}),
      ...(cells.parentName ? { parentName: cells.parentName } : {}),
      ...(mobile ? { mobile } : {}),
      ...(cells.category ? { category: cells.category.slice(0, 20) } : {}),
      ...(cells.allotmentNo ? { allotmentNo: cells.allotmentNo.slice(0, 40) } : {}),
    });
    result('ok', null);
  });
  return out;
}

function guard(x: Ctx, body: { rows: string[][] }): void {
  const reason = importReason(x);
  if (reason) throw forbidden('IMPORT_NOT_POSSIBLE', reason);
  if (body.rows.filter((r) => !isBlankRow(r)).length === 0) throw fieldError('rows', 'The file has no rows.', 'NO_ROWS');
  if (body.rows.filter((r) => !isBlankRow(r)).length > RTE_IMPORT_MAX_ROWS) throw fieldError('rows', `Use ${RTE_IMPORT_MAX_ROWS} rows or fewer.`, 'TOO_MANY_ROWS');
}

route('POST', '/schools/:id/admissions/rte-import/check', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.rteImport);
  const body = validate(rteCheckSchema, ctx.body);
  if (!/\.(xlsx|csv)$/i.test(body.fileName)) throw fieldError('fileName', 'Choose an Excel (.xlsx) or CSV file', 'FILE_TYPE');
  guard(x, body);
  const r = checkRows(x, body);
  const dto: RteCheckDto = { fileName: body.fileName, round: body.round, summary: r.summary, missing: r.missing.map(labelOf), rows: r.rows, fields: r.fields };
  return dto;
});

/* ---------- the import ---------- */

route('POST', '/schools/:id/admissions/rte-import', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.rteImport);
  const { c, s, st } = x;
  const body = validate(rteCheckSchema, ctx.body);
  if (!/\.(xlsx|csv)$/i.test(body.fileName)) throw fieldError('fileName', 'Choose an Excel (.xlsx) or CSV file', 'FILE_TYPE');
  guard(x, body);
  const r = checkRows(x, body);
  if (r.missing.length > 0) throw badRequest('MAPPING_INCOMPLETE', `Choose the column for ${r.missing.map(labelOf).join(' and ')}.`);
  if (r.summary.errors > 0) throw badRequest('IMPORT_HAS_ERRORS', `${r.summary.errors} ${r.summary.errors === 1 ? 'row has an error' : 'rows have errors'}. Fix the file and check it again. Nothing was saved.`);
  if (r.summary.toAdd === 0) throw badRequest('NOTHING_TO_ADD', 'There is nothing to add: every row is a duplicate.');
  if (!st.rteClass || !st.yearId) throw badRequest('IMPORT_NOT_POSSIBLE', importReason(x) ?? 'Set the RTE entry class in Admission settings first.');
  const importId = id('rte');
  for (const row of [...r.parsed.values()].sort((p, q) => p.row - q.row)) {
    createApplication(c.db, s, st, {
      firstName: row.firstName,
      lastName: row.lastName,
      gender: row.gender ?? 'other',
      dob: row.dob,
      classKey: st.rteClass,
      ...(row.parentName ? { father: { name: row.parentName, mobile: row.mobile ?? '' } } : {}),
      mobile: row.mobile ?? '',
      address: { line1: 'To be collected', city: s.city, state: s.state, pin: s.pin },
      source: 'RTE allotment list',
      ...(row.category ? { extras: { category: row.category } } : {}),
      quota: 'rte',
      rteImportId: importId,
      ...(row.allotmentNo ? { rteAllotmentNo: row.allotmentNo } : {}),
      by: c.person.name,
      now: ctx.now,
      today: c.today,
    });
  }
  const added = r.summary.toAdd;
  const skipped = r.summary.duplicates;
  const rec: RteImportRecord = { id: importId, orgId: s.orgId, schoolId: s.id, yearId: st.yearId, round: body.round, fileName: body.fileName, rowCount: r.summary.total, added, skipped, importedBy: c.person.name, importedAt: ctx.now };
  c.db.rteImports.push(rec);
  logEvent('rte_list_imported', `${body.fileName}, round ${body.round}, ${added} added, ${skipped} skipped at ${s.name} by ${c.person.name}`, c.person.id);
  const dto: RteImportResultDto = { importId, added, skipped, message: `${added} ${added === 1 ? 'application' : 'applications'} added. ${skipped} skipped.` };
  return dto;
});
