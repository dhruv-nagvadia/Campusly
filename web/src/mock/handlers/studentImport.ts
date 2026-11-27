import type {
  ErrorFileDto,
  FixCellDto,
  ImportCheckDto,
  ImportDraftDto,
  ImportDraftSummaryDto,
  ImportHistoryDto,
  ImportJobDto,
  ImportResultDto,
  ImportRowDto,
  ImportStateDto,
  PhotoPreviewDto,
  PhotoResultDto,
  RollBackResultDto,
} from '@/api/dto/studentImport';
import { IMPORT_DRAFT_DAYS, IMPORT_FIELDS, IMPORT_INLINE_FIX_MAX, IMPORT_MAX_ROWS, guessField } from '@/domain/students';
import { createDraftSchema, consentSchema, fixCellSchema, IMPORT_FILE_ERROR, IMPORT_NO_ROWS, IMPORT_TOO_MANY, mappingSchema, photoUploadSchema } from '@/lib/validationStudentImport';
import { id } from '@/lib/ids';
import type { ImportJobRecord, SchoolRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import {
  checkJob,
  checkPhotos,
  commitJob,
  errorFileCsv,
  guessMapping,
  isBlankRow,
  mappedKeys,
  missingRequired,
  openDraftOf,
  purgeExpired,
  rollBackJob,
  rollBackReason,
  summaryOf,
  type CheckedRow,
  type CheckOutcome,
} from '../importService';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { currentYearOf, requireStudentEdit, studentAccess, studentReason, type StudentAcc } from '../studentService';
import { validate } from './auth';
import { caller, fieldError, findSchool, isPrincipalOf, type Caller } from './schools';

/**
 * Flow 9 (B): student import (staging, mapping, check, fix, commit), history, roll back, photos.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14B. Row checks: ../importService.ts.
 */

const DAY = 86_400_000;
const NO_PAGE = 'Your role cannot open this page.';
const DEFAULT_PAGE_SIZE = 50;

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  a: StudentAcc;
  now: number;
}

function open(ctx: RequestCtx, needEdit: boolean): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = studentAccess(c, s);
  if (needEdit) requireStudentEdit(c, s, a.edit);
  else if (!a.view) throw forbidden('NOT_ALLOWED', NO_PAGE);
  purgeExpired(c.db, s.id, ctx.now);
  return { c, s, a, now: ctx.now };
}

const canContinue = (x: Ctx, job: ImportJobRecord): boolean => job.runByPersonId === x.c.person.id || isPrincipalOf(x.c, x.s);

function draftFor(x: Ctx, jobId: string | undefined): ImportJobRecord {
  const job = x.c.db.importJobs.find((j) => j.id === jobId && j.schoolId === x.s.id && j.type === 'students' && j.status === 'draft');
  if (!job) throw notFound('This draft was not found. It may have expired or been discarded.');
  if (!canContinue(x, job)) throw forbidden('DRAFT_NOT_YOURS', `This draft was started by ${job.runBy}. Only they or the Principal can continue it.`);
  return job;
}

const sensitiveFilled = (job: ImportJobRecord): boolean =>
  IMPORT_FIELDS.filter((f) => f.sensitive).some((f) => {
    const col = job.mapping[f.key];
    return col !== null && col !== undefined && job.rows.some((r) => (r[col] ?? '').trim() !== '');
  });

function draftDto(job: ImportJobRecord): ImportDraftDto {
  return {
    id: job.id,
    fileName: job.fileName,
    rowCount: job.rows.filter((r) => !isBlankRow(r)).length,
    headers: job.headers,
    sample: job.rows.filter((r) => !isBlankRow(r)).slice(0, 3),
    mapping: job.mapping,
    missing: missingRequired(job.mapping),
    needsConsent: sensitiveFilled(job),
    consentConfirmed: job.consentConfirmed,
    consentConfirmedBy: job.consentConfirmedBy ?? null,
    consentConfirmedAt: job.consentConfirmedAt ?? null,
    runBy: job.runBy,
    startedAt: job.startedAt,
    expiresAt: job.expiresAt ?? 0,
  };
}

function draftSummary(x: Ctx, job: ImportJobRecord): ImportDraftSummaryDto {
  return { id: job.id, fileName: job.fileName, rows: job.rows.filter((r) => !isBlankRow(r)).length, runBy: job.runBy, startedAt: job.startedAt, expiresAt: job.expiresAt ?? 0, canContinue: canContinue(x, job) };
}

function importReason(x: Ctx): string | null {
  return studentReason(x.c, x.s, x.a.edit) ?? (currentYearOf(x.c.db, x.s.id) ? null : 'Make an academic year Current before importing students.');
}

/* ---------- state, history ---------- */

route('GET', '/schools/:id/students/import', (ctx) => {
  const x = open(ctx, false);
  const y = currentYearOf(x.c.db, x.s.id);
  const draft = openDraftOf(x.c.db, x.s.id);
  const dto: ImportStateDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    yearName: y?.name ?? null,
    draft: draft ? draftSummary(x, draft) : null,
    can: { import: importReason(x) === null },
    readOnlyReason: importReason(x),
  };
  return dto;
});

function jobDto(x: Ctx, j: ImportJobRecord): ImportJobDto {
  const reason = rollBackReason(x.c.db, j, x.now);
  const done = j.type === 'students' && j.status === 'imported';
  return {
    id: j.id,
    fileName: j.fileName,
    type: j.type,
    status: j.status,
    rows: j.rowCount,
    imported: j.imported ?? null,
    linked: j.linkedToFamilies ?? null,
    runBy: j.runBy,
    startedAt: j.startedAt,
    finishedAt: j.finishedAt ?? null,
    expiresAt: j.status === 'draft' ? (j.expiresAt ?? null) : null,
    failReason: j.failReason ?? null,
    rolledBackAt: j.rolledBackAt ?? null,
    rolledBackBy: j.rolledBackBy ?? null,
    canContinue: j.status === 'draft' && canContinue(x, j),
    rollBack: { allowed: done && reason === null && x.a.edit, reason: done || j.type === 'photos' ? reason : null, until: done && j.finishedAt ? j.finishedAt + 24 * 3_600_000 : null },
  };
}

route('GET', '/schools/:id/students/imports', (ctx) => {
  const x = open(ctx, false);
  const jobs = x.c.db.importJobs.filter((j) => j.schoolId === x.s.id).sort((a, b) => b.startedAt - a.startedAt);
  const dto: ImportHistoryDto = { schoolId: x.s.id, schoolName: x.s.name, jobs: jobs.map((j) => jobDto(x, j)), can: { import: importReason(x) === null }, readOnlyReason: importReason(x) };
  return dto;
});

route('POST', '/schools/:id/students/imports/:jobId/rollback', (ctx) => {
  const x = open(ctx, true);
  const job = x.c.db.importJobs.find((j) => j.id === ctx.params.jobId && j.schoolId === x.s.id);
  if (!job) throw notFound('This import was not found.');
  const reason = rollBackReason(x.c.db, job, x.now);
  if (reason) throw badRequest('CANNOT_ROLL_BACK', `This import cannot be rolled back because ${reason}.`);
  const removed = rollBackJob(x.c.db, x.s, job, x.c.person, x.now);
  logEvent('student_import_rolled_back', `Import of ${job.fileName} rolled back at ${x.s.name}: ${removed} students removed, by ${x.c.person.name}`, x.c.person.id);
  const dto: RollBackResultDto = { message: `${removed} ${removed === 1 ? 'student was' : 'students were'} removed. ${job.fileName} is rolled back.`, removed };
  return dto;
});

/* ---------- draft: upload and mapping ---------- */

route('POST', '/schools/:id/students/import/drafts', (ctx) => {
  const x = open(ctx, true);
  const y = currentYearOf(x.c.db, x.s.id);
  if (!y) throw badRequest('NO_CURRENT_YEAR', 'Make an academic year Current before importing students.');
  const body = validate(createDraftSchema, ctx.body);
  if (!/\.(xlsx|csv)$/i.test(body.fileName)) throw fieldError('fileName', IMPORT_FILE_ERROR, 'FILE_TYPE');
  const used = body.rows.filter((r) => !isBlankRow(r)).length;
  if (used === 0) throw fieldError('rows', IMPORT_NO_ROWS, 'NO_ROWS');
  if (used > IMPORT_MAX_ROWS) throw fieldError('rows', IMPORT_TOO_MANY, 'TOO_MANY_ROWS');
  const existing = openDraftOf(x.c.db, x.s.id);
  if (existing) throw badRequest('DRAFT_EXISTS', `There is already an open draft (${existing.fileName}, started by ${existing.runBy}). Continue or discard it first.`);
  const job: ImportJobRecord = {
    id: id('imp'),
    orgId: x.s.orgId,
    schoolId: x.s.id,
    yearId: y.id,
    type: 'students',
    fileName: body.fileName,
    headers: body.headers.map((h) => h.trim()),
    rows: body.rows.map((r) => r.map((cell) => cell ?? '')),
    mapping: guessMapping(body.headers, guessField),
    consentConfirmed: false,
    status: 'draft',
    rowCount: used,
    createdStudentIds: [],
    createdFamilyIds: [],
    runBy: x.c.person.name,
    runByPersonId: x.c.person.id,
    startedAt: x.now,
    expiresAt: x.now + IMPORT_DRAFT_DAYS * DAY,
  };
  x.c.db.importJobs.push(job);
  logEvent('student_import_started', `${body.fileName}, ${used} rows, at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  return draftDto(job);
});

route('GET', '/schools/:id/students/import/drafts/:jobId', (ctx) => {
  const x = open(ctx, true);
  return draftDto(draftFor(x, ctx.params.jobId));
});

route('PUT', '/schools/:id/students/import/drafts/:jobId/mapping', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  const body = validate(mappingSchema, ctx.body);
  const known = new Set(IMPORT_FIELDS.map((f) => f.key));
  const mapping: ImportJobRecord['mapping'] = {};
  const usedBy = new Map<number, string>();
  for (const f of IMPORT_FIELDS) {
    const col = body.mapping[f.key] ?? null;
    if (col !== null && col >= job.headers.length) throw fieldError(f.key, 'This column is not in the file', 'COLUMN_UNKNOWN');
    if (col !== null && usedBy.has(col)) throw fieldError(f.key, `This column is already used for ${usedBy.get(col)}`, 'COLUMN_USED');
    if (col !== null) usedBy.set(col, f.label);
    mapping[f.key] = col;
  }
  for (const k of Object.keys(body.mapping)) if (!known.has(k)) throw badRequest('FIELD_UNKNOWN', 'One of the fields is not known.');
  const missing = missingRequired(mapping);
  if (missing.length > 0) {
    const fields: Record<string, string> = {};
    for (const k of missing) fields[k] = `Choose the column for ${IMPORT_FIELDS.find((f) => f.key === k)?.label ?? k}`;
    throw badRequest('MAPPING_INCOMPLETE', Object.values(fields)[0] ?? 'Choose the missing columns.', fields);
  }
  job.mapping = mapping;
  // a different set of columns needs the confirmation again
  job.consentConfirmed = false;
  delete job.consentConfirmedBy;
  delete job.consentConfirmedAt;
  return draftDto(job);
});

route('POST', '/schools/:id/students/import/drafts/:jobId/consent', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  const body = validate(consentSchema, ctx.body);
  job.consentConfirmed = body.confirmed;
  if (body.confirmed) {
    job.consentConfirmedBy = x.c.person.name;
    job.consentConfirmedAt = x.now;
  } else {
    delete job.consentConfirmedBy;
    delete job.consentConfirmedAt;
  }
  return draftDto(job);
});

/* ---------- draft: check and fix ---------- */

function requireMapped(job: ImportJobRecord): void {
  if (missingRequired(job.mapping).length > 0) throw badRequest('MAPPING_INCOMPLETE', 'Choose the column for every required field first.');
}

const rowDto = (r: CheckedRow): ImportRowDto => ({ row: r.row, cells: r.cells, status: r.problems.length > 0 ? 'error' : r.notice ? 'notice' : 'ok', problems: r.problems, notice: r.notice });

route('GET', '/schools/:id/students/import/drafts/:jobId/check', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  requireMapped(job);
  const outcome = checkJob(x.c.db, job, x.c.today);
  const filter = ctx.query.filter === 'all' || ctx.query.filter === 'notices' ? ctx.query.filter : 'errors';
  const pageSize = Math.min(100, Math.max(1, Number(ctx.query.pageSize) || DEFAULT_PAGE_SIZE));
  const matching = outcome.rows.filter((r) => (filter === 'all' ? true : filter === 'errors' ? r.problems.length > 0 : r.problems.length === 0 && !!r.notice));
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number(ctx.query.page) || 1));
  const dto: ImportCheckDto = {
    jobId: job.id,
    fileName: job.fileName,
    summary: summaryOf(job, outcome),
    fields: mappedKeys(job),
    rows: matching.slice((page - 1) * pageSize, page * pageSize).map(rowDto),
    matching: matching.length,
    page,
    pageSize,
  };
  return dto;
});

function inlineGate(outcome: CheckOutcome): void {
  const errors = outcome.rows.filter((r) => r.problems.length > 0).length;
  if (errors > IMPORT_INLINE_FIX_MAX) throw badRequest('INLINE_OFF', `More than ${IMPORT_INLINE_FIX_MAX} rows have errors. Download the error file, fix it and upload again.`);
}

function rowIndex(job: ImportJobRecord, raw: string | undefined): number {
  const row = Number(raw);
  const index = row - 2;
  if (!Number.isInteger(row) || index < 0 || index >= job.rows.length || isBlankRow(job.rows[index] ?? [])) throw notFound('This row was not found.');
  return index;
}

route('PATCH', '/schools/:id/students/import/drafts/:jobId/rows/:row', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  requireMapped(job);
  inlineGate(checkJob(x.c.db, job, x.c.today));
  const index = rowIndex(job, ctx.params.row);
  const body = validate(fixCellSchema, ctx.body);
  const col = job.mapping[body.field];
  if (col === null || col === undefined) throw fieldError('field', 'This column is not in your file. Add it to the file and upload again.', 'COLUMN_MISSING');
  const raw = job.rows[index]!;
  while (raw.length <= col) raw.push('');
  raw[col] = body.value.trim();
  const outcome = checkJob(x.c.db, job, x.c.today);
  const checked = outcome.rows.find((r) => r.row === index + 2);
  if (!checked) throw notFound('This row was not found.');
  const dto: FixCellDto = { row: rowDto(checked), summary: summaryOf(job, outcome) };
  return dto;
});

route('DELETE', '/schools/:id/students/import/drafts/:jobId/rows/:row', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  requireMapped(job);
  inlineGate(checkJob(x.c.db, job, x.c.today));
  const index = rowIndex(job, ctx.params.row);
  // the row stays in place (blank) so the other rows keep their sheet numbers
  job.rows[index] = job.rows[index]!.map(() => '');
  job.rowCount = job.rows.filter((r) => !isBlankRow(r)).length;
  const dto: FixCellDto = { row: { row: index + 2, cells: {}, status: 'ok', problems: [], notice: null }, summary: summaryOf(job, checkJob(x.c.db, job, x.c.today)) };
  return dto;
});

route('GET', '/schools/:id/students/import/drafts/:jobId/error-file', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  requireMapped(job);
  const base = job.fileName.replace(/\.(xlsx|csv)$/i, '');
  const dto: ErrorFileDto = { fileName: `${base}-errors.csv`, csv: errorFileCsv(job, checkJob(x.c.db, job, x.c.today)) };
  return dto;
});

/* ---------- draft: commit, discard ---------- */

route('POST', '/schools/:id/students/import/drafts/:jobId/commit', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  requireMapped(job);
  const y = currentYearOf(x.c.db, x.s.id);
  if (!y) throw badRequest('NO_CURRENT_YEAR', 'Make an academic year Current before importing students.');
  const outcome = checkJob(x.c.db, job, x.c.today);
  const summary = summaryOf(job, outcome);
  if (!summary.canImport) throw badRequest(summary.errors > 0 ? 'HAS_ERRORS' : summary.needsConsent && !summary.consentConfirmed ? 'CONSENT_NEEDED' : 'NOTHING_TO_IMPORT', summary.importReason ?? 'This file cannot be imported.');
  const r = commitJob(x.c.db, x.s, y, job, outcome, x.c.person, x.now, x.c.today);
  logEvent('student_import_finished', `Import of ${job.fileName} finished: ${r.imported} students imported at ${x.s.name}, by ${x.c.person.name}`, x.c.person.id);
  const dto: ImportResultDto = {
    jobId: job.id,
    fileName: job.fileName,
    imported: r.imported,
    linked: r.linked,
    message: `${r.imported} ${r.imported === 1 ? 'student' : 'students'} imported. ${r.linked} linked to existing families.`,
  };
  return dto;
});

route('DELETE', '/schools/:id/students/import/drafts/:jobId', (ctx) => {
  const x = open(ctx, true);
  const job = draftFor(x, ctx.params.jobId);
  x.c.db.importJobs = x.c.db.importJobs.filter((j) => j !== job);
  logEvent('student_import_discarded', `Draft ${job.fileName} discarded at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  return { ok: true };
});

/* ---------- photos ---------- */

route('POST', '/schools/:id/students/photos/check', (ctx) => {
  const x = open(ctx, true);
  const body = validate(photoUploadSchema, ctx.body);
  const r = checkPhotos(x.c.db, x.s, body.files, body.replaceExisting);
  const dto: PhotoPreviewDto = {
    zipName: body.zipName,
    files: body.files.length,
    matched: r.matched.map(({ fileKey: _unused, ...m }) => m),
    notMatched: r.notMatched,
    rejected: r.rejected,
    withoutPhoto: r.withoutPhoto,
  };
  return dto;
});

route('POST', '/schools/:id/students/photos', (ctx) => {
  const x = open(ctx, true);
  const body = validate(photoUploadSchema, ctx.body);
  const r = checkPhotos(x.c.db, x.s, body.files, body.replaceExisting);
  let added = 0;
  let replaced = 0;
  const touched: string[] = [];
  for (const m of r.matched) {
    const st = x.c.db.students.find((s) => s.id === m.studentId);
    if (!st || m.action === 'keep') continue;
    st.photoName = m.fileName;
    touched.push(st.id);
    if (m.action === 'add') added += 1;
    else replaced += 1;
  }
  const kept = r.matched.filter((m) => m.action === 'keep').length;
  const y = currentYearOf(x.c.db, x.s.id);
  const job: ImportJobRecord = {
    id: id('imp'),
    orgId: x.s.orgId,
    schoolId: x.s.id,
    yearId: y?.id ?? '',
    type: 'photos',
    fileName: body.zipName,
    headers: [],
    rows: [],
    mapping: {},
    consentConfirmed: false,
    status: 'imported',
    rowCount: body.files.length,
    imported: added + replaced,
    createdStudentIds: [],
    createdFamilyIds: [],
    photoStudentIds: touched,
    runBy: x.c.person.name,
    runByPersonId: x.c.person.id,
    startedAt: x.now,
    finishedAt: x.now,
  };
  x.c.db.importJobs.push(job);
  logEvent('student_photos_uploaded', `${added + replaced} photos from ${body.zipName} at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  const dto: PhotoResultDto = {
    jobId: job.id,
    added,
    replaced,
    kept,
    notMatched: r.notMatched.length,
    rejected: r.rejected.length,
    withoutPhoto: r.withoutPhoto,
    message: `${added + replaced} ${added + replaced === 1 ? 'photo' : 'photos'} added`,
  };
  return dto;
});
