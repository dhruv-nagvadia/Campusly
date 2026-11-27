import type {
  ExamCopyInputDto,
  ExamExportInputDto,
  ExamGroupsInputDto,
  ExamInputDto,
  ExamPackApplyInputDto,
  ExamPapersInputDto,
  ExamReopenInputDto,
  ExamSettingsInputDto,
  FormulaCalcInputDto,
  FormulaSaveInputDto,
  GradingCreateInputDto,
  GradingSaveInputDto,
} from '@/api/dto/exams';
import type { ExamStatus } from '@/domain/exams';
import { canExport, examAccess } from '../examAccess';
import { denied, ensureGroups, schoolLock, type ExamX } from '../examCore';
import { calcFormula, deleteFormula, formulaOverview, getFormula, markFormulaReady, saveFormula } from '../examFormulaService';
import { createScheme, deleteScheme, gradingList, markSchemeReady, saveScheme } from '../examGradingService';
import { applyPack, copyFromYear, copySources, packPreview } from '../examPackService';
import { createExam, deleteExam, reopenSetup, savePapers, updateExam } from '../examService';
import { groupsDto, saveGroups, settingsDto, saveSettings } from '../examSettingsService';
import { examDto, examOrThrow, exportList, listDto } from '../examViews';
import { getDb } from '../db';
import { requireSession, route, type RequestCtx } from '../server';
import { caller, findSchool } from './schools';

/**
 * Flow 15a-1 routes: exam setup. Every path is under `/schools/:id/exams`. The fixed paths are registered BEFORE `/:eid` (route order of section 19.8).
 * A parent, a student or a role without exam rights answers 403 `NOT_ALLOWED` ("You cannot see this page."); an exam, scale, formula or group the
 * caller may not see answers 404 (same text as "missing"). The first request that touches a school makes its starter exam groups (EX38).
 * Contract: src/api/endpoints/exams.ts.
 */

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;

function open(ctx: RequestCtx): ExamX {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || (a.kind !== 'school' && a.kind !== 'trust')) throw denied();
  const c = caller(ctx);
  const school = findSchool(c, ctx.params.id);
  ensureGroups(c.db, school);
  const acc = examAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, school);
  if (!acc) throw denied();
  return { db: c.db, school, person: c.person, acc, now: ctx.now, today: c.today, lock: schoolLock(c.db, school, ctx.now) };
}

const E = '/schools/:id/exams';

route('GET', E, (ctx) => listDto(open(ctx), { yearId: q(ctx, 'yearId'), termId: q(ctx, 'termId'), groupId: q(ctx, 'groupId'), status: q(ctx, 'status') as ExamStatus | undefined, q: q(ctx, 'q') }));
route('POST', E, (ctx) => createExam(open(ctx), body<ExamInputDto>(ctx)));
route('POST', `${E}/export`, (ctx) => {
  const x = open(ctx);
  if (!canExport(x.acc)) throw denied();
  return exportList(x, body<ExamExportInputDto>(ctx).yearId);
});

route('GET', `${E}/pack/preview`, (ctx) => packPreview(open(ctx), q(ctx, 'groupId'), q(ctx, 'yearId')));
route('POST', `${E}/pack/apply`, (ctx) => applyPack(open(ctx), body<ExamPackApplyInputDto>(ctx)));
route('GET', `${E}/copy-sources`, (ctx) => copySources(open(ctx), q(ctx, 'yearId')));
route('POST', `${E}/copy`, (ctx) => copyFromYear(open(ctx), body<ExamCopyInputDto>(ctx)));

route('GET', `${E}/settings`, (ctx) => settingsDto(open(ctx)));
route('PUT', `${E}/settings`, (ctx) => saveSettings(open(ctx), body<ExamSettingsInputDto>(ctx)));
route('GET', `${E}/groups`, (ctx) => groupsDto(open(ctx), q(ctx, 'yearId')));
route('PUT', `${E}/groups`, (ctx) => saveGroups(open(ctx), body<ExamGroupsInputDto>(ctx)));

route('GET', `${E}/grading`, (ctx) => gradingList(open(ctx), q(ctx, 'yearId')));
route('POST', `${E}/grading`, (ctx) => createScheme(open(ctx), body<GradingCreateInputDto>(ctx)));
route('PUT', `${E}/grading/:sid`, (ctx) => saveScheme(open(ctx), ctx.params.sid, body<GradingSaveInputDto>(ctx)));
route('DELETE', `${E}/grading/:sid`, (ctx) => deleteScheme(open(ctx), ctx.params.sid));
route('POST', `${E}/grading/:sid/ready`, (ctx) => markSchemeReady(open(ctx), ctx.params.sid));

route('GET', `${E}/formula/overview`, (ctx) => formulaOverview(open(ctx), q(ctx, 'yearId')));
route('GET', `${E}/formula`, (ctx) => getFormula(open(ctx), q(ctx, 'yearId'), q(ctx, 'groupId'), q(ctx, 'termId')));
route('PUT', `${E}/formula`, (ctx) => saveFormula(open(ctx), body<FormulaSaveInputDto>(ctx)));
route('POST', `${E}/formula/calc`, (ctx) => calcFormula(open(ctx), body<FormulaCalcInputDto>(ctx)));
route('DELETE', `${E}/formula/:fid`, (ctx) => deleteFormula(open(ctx), ctx.params.fid));
route('POST', `${E}/formula/:fid/ready`, (ctx) => markFormulaReady(open(ctx), ctx.params.fid));

route('GET', `${E}/:eid`, (ctx) => {
  const x = open(ctx);
  return examDto(x, examOrThrow(x, ctx.params.eid));
});
route('PUT', `${E}/:eid`, (ctx) => {
  const x = open(ctx);
  examOrThrow(x, ctx.params.eid);
  return updateExam(x, ctx.params.eid, body<ExamInputDto>(ctx));
});
route('DELETE', `${E}/:eid`, (ctx) => {
  const x = open(ctx);
  examOrThrow(x, ctx.params.eid);
  return deleteExam(x, ctx.params.eid);
});
route('PUT', `${E}/:eid/papers`, (ctx) => {
  const x = open(ctx);
  examOrThrow(x, ctx.params.eid);
  return savePapers(x, ctx.params.eid, body<ExamPapersInputDto>(ctx));
});
route('POST', `${E}/:eid/reopen`, (ctx) => {
  const x = open(ctx);
  examOrThrow(x, ctx.params.eid);
  return reopenSetup(x, ctx.params.eid, body<ExamReopenInputDto>(ctx));
});
