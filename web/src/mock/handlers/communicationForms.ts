import type { FormDownloadInputDto, PaperConsentInputDto, ParentAnswerInputDto } from '@/api/dto/communicationForms';
import { schoolLock } from './academicYears';
import { circularFor, guard, listAccess, parentCircular, parentOpen, reading, type Open } from './communication';
import { answerForm, closeForm, downloadCsv, formOf, historyDto, paperOptionsDto, parentFormDto, printDto, recordPaper, resultsDto, responsesDto, sentForm } from '../formService';
import { forbidden, HttpError } from '../http';
import { route, type RequestCtx } from '../server';

/**
 * Flow 14a-2 routes: results, lists, history, CSV, print, closing and paper consent for the sender, and the parent's answer block.
 * Contract: src/api/endpoints/communicationForms.ts. Rules and records: formService.ts, formCore.ts.
 */

/** A read of a sent form: due steps are released first, so a form past its date shows closed (R30). */
function formRead(ctx: RequestCtx): { o: Open; c: ReturnType<typeof sentForm> } {
  const o = reading(ctx);
  listAccess(o);
  return { o, c: sentForm(circularFor(o, ctx.params.cid)) };
}

route('GET', '/schools/:id/circulars/:cid/responses', (ctx) => {
  const { o, c } = formRead(ctx);
  return resultsDto(o.x, c, schoolLock(o.c, o.s)?.message ?? null);
});

route('GET', '/schools/:id/circulars/:cid/responses/list', (ctx) => {
  const { o, c } = formRead(ctx);
  return responsesDto(o.x, c, { state: ctx.query.state, option: ctx.query.option, divisionId: ctx.query.divisionId, q: ctx.query.q, page: ctx.query.page });
});

route('GET', '/schools/:id/circulars/:cid/responses/history', (ctx) => {
  const { o, c } = formRead(ctx);
  return historyDto(o.x, c, ctx.query.key ?? '');
});

route('POST', '/schools/:id/circulars/:cid/responses/download', (ctx) => {
  const { o, c } = formRead(ctx);
  return downloadCsv(o.x, c, ((ctx.body ?? {}) as Partial<FormDownloadInputDto>).part);
});

route('POST', '/schools/:id/circulars/:cid/responses/print', (ctx) => {
  const { o, c } = formRead(ctx);
  return printDto(o.x, c);
});

route('POST', '/schools/:id/circulars/:cid/close', (ctx) => {
  const o = reading(ctx);
  listAccess(o);
  guard(o);
  return closeForm(o.x, sentForm(circularFor(o, ctx.params.cid)));
});

route('GET', '/schools/:id/circulars/:cid/responses/paper-options', (ctx) => {
  const { o, c } = formRead(ctx);
  return paperOptionsDto(o.x, c, ctx.query.q);
});

route('POST', '/schools/:id/circulars/:cid/responses/paper', (ctx) => {
  const o = reading(ctx);
  listAccess(o);
  guard(o);
  return recordPaper(o.x, sentForm(circularFor(o, ctx.params.cid)), (ctx.body ?? {}) as Partial<PaperConsentInputDto>);
});

/* ---------- the parent ---------- */

/** Only a Parent workspace answers: a Student (or anyone else) gets NOT_ALLOWED. */
function parentForm(ctx: RequestCtx) {
  try {
    return parentOpen(ctx);
  } catch (e) {
    if (e instanceof HttpError && e.body.code === 'NOT_PARENT') throw forbidden('NOT_ALLOWED', 'Only a parent can answer a poll or a consent form.');
    throw e;
  }
}

route('GET', '/parent/circulars/:cid/form', (ctx) => {
  const p = parentForm(ctx);
  const c = formOf(parentCircular(p, ctx.params.cid));
  return parentFormDto(p, c);
});

route('POST', '/parent/circulars/:cid/answer', (ctx) => {
  const p = parentForm(ctx);
  const c = formOf(parentCircular(p, ctx.params.cid));
  if (p.school.status === 'archived') throw forbidden('SCHOOL_ARCHIVED', 'This school is archived. Nothing can be changed.');
  if (p.school.status === 'suspended') throw forbidden('SCHOOL_SUSPENDED', 'This school is suspended. Contact Campusly support.');
  return answerForm(p, c, (ctx.body ?? {}) as Partial<ParentAnswerInputDto>);
});
