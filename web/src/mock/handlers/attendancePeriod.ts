import type { OpeningPreviewDto, OpeningResultDto, SavePeriodResult, StudentSubjectsDto } from '@/api/dto/attendancePeriod';
import { openingAttendanceSchema, savePeriodSchema } from '@/lib/validationAttendance';
import { attendanceAccess, canReadDivision, classOf, currentYear, type AttAccess } from '../attendanceService';
import {
  analyseOpening,
  importOpening,
  openingDto,
  periodRegisterDto,
  periodsDto,
  reportDivisions,
  savePeriod,
  studentSubjectsDto,
  subjectReportDto,
  type PX,
} from '../attendancePeriodService';
import { forbidden, HttpError, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { schoolLock } from './academicYears';
import { validate } from './auth';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 13f routes: my periods, the register of one period, the subject report, a student's subjects and the opening attendance import.
 * Screen docs f1 to f5; contract src/api/dto/attendancePeriod.ts.
 */

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

interface Ctx {
  c: Caller;
  acc: AttAccess;
  x: PX;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = attendanceAccess(c, s);
  return { c, acc, x: { db: c.db, school: s, today: c.today, now: ctx.now, acc, person: c.person } };
}

function guard(c: Caller, x: PX): void {
  const lock = schoolLock(c, x.school);
  if (lock) throw forbidden(lock.code, lock.message);
}

const dateParam = (raw: string | undefined, fallback: string): string => {
  if (raw === undefined || raw === '') return fallback;
  if (!isDate(raw)) throw new HttpError(400, 'VALIDATION_ERROR', 'Check the date', { fields: { date: 'Check the date' } });
  return raw;
};

const NO_OPEN = 'Your role cannot open this page.';

/* ---------- my periods ---------- */

route('GET', '/schools/:id/attendance/periods', (ctx) => {
  const { x, acc } = open(ctx);
  if (acc.countsOnly || acc.studentCountsOnly) throw forbidden('NOT_ALLOWED', NO_OPEN);
  return periodsDto(x, dateParam(ctx.query.date, x.today), ctx.query.divisionId || undefined);
});

/* ---------- the register of one period ---------- */

route('GET', '/schools/:id/attendance/divisions/:did/periods/:slot/register', (ctx) => {
  const { x, acc } = open(ctx);
  if (acc.countsOnly || acc.studentCountsOnly) throw forbidden('NOT_ALLOWED', NO_OPEN);
  return periodRegisterDto(x, ctx.params.did ?? '', ctx.params.slot ?? '', dateParam(ctx.query.date, x.today));
});

route('PUT', '/schools/:id/attendance/divisions/:did/periods/:slot/register', (ctx) => {
  const { c, x } = open(ctx);
  guard(c, x);
  const body = validate(savePeriodSchema, ctx.body);
  const divisionId = ctx.params.did ?? '';
  const slot = ctx.params.slot ?? '';
  const { changed } = savePeriod(x, divisionId, slot, { date: body.date, entries: body.entries.map((e) => ({ studentId: e.studentId, status: e.status, arrivedAt: e.arrivedAt })), clientRequestId: body.clientRequestId });
  const register = periodRegisterDto(x, divisionId, slot, body.date);
  const message = changed ? (register.counts.absent === 0 ? 'Full attendance!' : `${register.label} ${slot}: ${register.counts.present} present, ${register.counts.absent} absent.`) : 'Nothing changed. The register is saved.';
  return { register, message } satisfies SavePeriodResult;
});

/* ---------- subject-wise attendance ---------- */

route('GET', '/schools/:id/attendance/subjects', (ctx) => {
  const { x, acc } = open(ctx);
  if (acc.countsOnly || acc.studentCountsOnly) throw forbidden('NOT_ALLOWED', NO_OPEN);
  const { divisionId, from, to } = ctx.query;
  if (from && !isDate(from)) throw new HttpError(400, 'VALIDATION_ERROR', 'Check the date', { fields: { from: 'Check the date' } });
  if (to && !isDate(to)) throw new HttpError(400, 'VALIDATION_ERROR', 'Check the date', { fields: { to: 'Check the date' } });
  return subjectReportDto(x, divisionId || undefined, from || undefined, to || undefined);
});

route('GET', '/schools/:id/attendance/students/:sid/subjects', (ctx) => {
  const { x, acc } = open(ctx);
  const st = x.db.students.find((v) => v.id === ctx.params.sid && v.schoolId === x.school.id);
  if (!st) throw notFound('This student was not found.');
  if (acc.countsOnly || acc.studentCountsOnly) throw forbidden('NOT_ALLOWED', NO_OPEN);
  const year = currentYear(x.db, x.school.id);
  const en = year ? x.db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id) : undefined;
  const division = en?.divisionId ? x.db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const cls = division ? classOf(x.db, division) : undefined;
  const allowed = !!division && !!cls && (canReadDivision(acc, division, cls.key) || reportDivisions(x).some((d) => d.id === division.id));
  if (!allowed) {
    if (acc.markAll || acc.readAll || acc.scope) return { studentId: st.id, periodWise: false, subjects: [], overall: null, note: null } satisfies StudentSubjectsDto;
    throw forbidden('NOT_ALLOWED', NO_OPEN);
  }
  return studentSubjectsDto(x, st);
});

/* ---------- opening attendance import ---------- */

function importer(x: PX, acc: AttAccess): void {
  if (acc.kind === 'trust') throw forbidden('NOT_ALLOWED', 'Trustees can read attendance but not import it.');
  if (!acc.markAll) throw forbidden('NOT_ALLOWED', 'Only the Principal and the Administrative Officer import opening attendance.');
  if (!currentYear(x.db, x.school.id)) throw new HttpError(409, 'NO_CURRENT_YEAR', 'Create the current academic year first.');
}

route('GET', '/schools/:id/attendance/opening', (ctx) => {
  const { x, acc } = open(ctx);
  if (acc.kind === 'school' && !acc.markAll && !acc.readAll && !acc.scope) throw forbidden('NOT_ALLOWED', NO_OPEN);
  return openingDto(x);
});

route('POST', '/schools/:id/attendance/opening/preview', (ctx) => {
  const { c, x, acc } = open(ctx);
  guard(c, x);
  importer(x, acc);
  const body = validate(openingAttendanceSchema, ctx.body);
  const a = analyseOpening(x, body);
  const dto: OpeningPreviewDto = { valid: a.keep.length, errors: a.rows.filter((r) => r.error).length, replaces: a.keep.filter((k) => k.replaces).length, rows: a.rows.slice(0, 500) };
  return dto;
});

route('POST', '/schools/:id/attendance/opening', (ctx) => {
  const { c, x, acc } = open(ctx);
  guard(c, x);
  importer(x, acc);
  const body = validate(openingAttendanceSchema, ctx.body);
  const a = analyseOpening(x, body);
  if (a.keep.length === 0) throw new HttpError(400, 'NOTHING_TO_IMPORT', 'There are no valid rows to import.');
  const { batchId, replaced } = importOpening(x, body.fileName, a.keep);
  const dto: OpeningResultDto = { batchId, fileName: body.fileName, imported: a.keep.length, replaced };
  return dto;
});
