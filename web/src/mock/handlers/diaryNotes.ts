import type {
  NoteDecideManyInputDto,
  NoteDecisionInputDto,
  NoteEditInputDto,
  NoteInputDto,
  NotePhoneInputDto,
  NoteReplyInputDto,
  NoteTemplateEditDto,
  NoteTemplateInputDto,
  NotesBlockInputDto,
  NoteWithdrawInputDto,
  ParentReplyInputDto,
} from '@/api/dto/diaryNotes';
import { canBlockNotes, canSeeNote, TRUSTEE_NO_NOTES } from '../diaryNotesAccess';
import { currentDivisionOf, noteOf } from '../diaryNotesCore';
import { familiesNotOpenedDto, notSeenDto, overviewDto, registerCsv, studentNotesDto } from '../diaryNotesReports';
import {
  acknowledgeNote,
  createTemplate,
  decideMany,
  decideNote,
  editNote,
  editTemplate,
  informByPhone,
  markOpened,
  parentGuardian,
  parentNote,
  replyToParent,
  replyToTeacher,
  sendNoteAgain,
  setNotesBlock,
  withdrawNote,
  writeNotes,
} from '../diaryNotesService';
import { checkDto, detailDto, listDto, optionsDto, parentDetailDto, parentListDto, requireNotesPage, templatesDto } from '../diaryNotesViews';
import { forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { schoolLock } from './academicYears';
import { childOf, guard, open, parentOpen } from './diary';

/**
 * Flow 14b-II routes: notes to parents (write, lists, one note, edit, send again, decide, withdraw, reply, informed by phone), the Check list,
 * the class teacher lists, the overview and export, templates, the student page Notes tab, "Do not send notes", and the parent's Notes.
 * Contract: src/api/endpoints/diaryNotes.ts and the brief section 20. The fixed paths (`options`, `check`, `not-seen`, `families-not-opened`,
 * `decide-many`) are registered before `/notes/:noteId`. Rules: diaryNotesService.ts; DTOs: diaryNotesViews.ts and diaryNotesReports.ts.
 */

function noteFor(o: ReturnType<typeof open>, id: string | undefined) {
  requireNotesPage(o.acc);
  const n = noteOf(o.c.db, o.s.id, id);
  if (!n || !canSeeNote(o.c.db, o.acc, n, currentDivisionOf(o.c.db, n))) throw notFound('This note was not found.');
  return n;
}

/* ---------- write and lists ---------- */

route('GET', '/schools/:id/diary/notes/options', (ctx) => optionsDto(open(ctx).x, ctx.query.divisionId || undefined));

route('POST', '/schools/:id/diary/notes', (ctx) => {
  const o = open(ctx);
  requireNotesPage(o.acc);
  guard(o);
  return writeNotes(o.x, (ctx.body ?? {}) as NoteInputDto);
});

route('GET', '/schools/:id/diary/notes', (ctx) =>
  listDto(open(ctx).x, {
    scope: ctx.query.scope,
    tab: ctx.query.tab,
    category: ctx.query.category,
    status: ctx.query.status,
    seen: ctx.query.seen,
    studentId: ctx.query.studentId,
    divisionId: ctx.query.divisionId,
    page: ctx.query.page,
  }),
);

route('GET', '/schools/:id/diary/notes/check', (ctx) => checkDto(open(ctx).x));
route('GET', '/schools/:id/diary/notes/not-seen', (ctx) => notSeenDto(open(ctx).x, ctx.query.divisionId || undefined));
route('GET', '/schools/:id/diary/notes/families-not-opened', (ctx) => familiesNotOpenedDto(open(ctx).x, ctx.query.divisionId || undefined));

route('POST', '/schools/:id/diary/notes/decide-many', (ctx) => {
  const o = open(ctx);
  const body = (ctx.body ?? {}) as Partial<NoteDecideManyInputDto>;
  requireNotesPage(o.acc);
  guard(o);
  const visible = (n: NonNullable<ReturnType<typeof noteOf>>): boolean => canSeeNote(o.c.db, o.acc, n, currentDivisionOf(o.c.db, n));
  if (o.acc.kind !== 'school' || (o.acc.role !== 'principal' && o.acc.role !== 'vice_principal' && !o.acc.scope)) throw forbidden('NOT_ALLOWED', 'Your role does not check notes.');
  return decideMany(o.x, Array.isArray(body.noteIds) ? body.noteIds.map(String) : [], visible);
});

/* ---------- one note ---------- */

route('GET', '/schools/:id/diary/notes/:noteId', (ctx) => {
  const o = open(ctx);
  return detailDto(o.x, noteFor(o, ctx.params.noteId));
});

route('PUT', '/schools/:id/diary/notes/:noteId', (ctx) => {
  const o = open(ctx);
  const n = noteFor(o, ctx.params.noteId);
  guard(o);
  return editNote(o.x, n, (ctx.body ?? {}) as NoteEditInputDto);
});

route('POST', '/schools/:id/diary/notes/:noteId/send', (ctx) => {
  const o = open(ctx);
  const n = noteFor(o, ctx.params.noteId);
  guard(o);
  return sendNoteAgain(o.x, n);
});

route('POST', '/schools/:id/diary/notes/:noteId/decision', (ctx) => {
  const o = open(ctx);
  const n = noteFor(o, ctx.params.noteId);
  guard(o);
  return decideNote(o.x, n, (ctx.body ?? {}) as Partial<NoteDecisionInputDto>);
});

route('POST', '/schools/:id/diary/notes/:noteId/withdraw', (ctx) => {
  const o = open(ctx);
  const n = noteFor(o, ctx.params.noteId);
  guard(o);
  return withdrawNote(o.x, n, String(((ctx.body ?? {}) as Partial<NoteWithdrawInputDto>).reason ?? ''));
});

route('POST', '/schools/:id/diary/notes/:noteId/replies', (ctx) => {
  const o = open(ctx);
  const n = noteFor(o, ctx.params.noteId);
  guard(o);
  return replyToParent(o.x, n, (ctx.body ?? {}) as Partial<NoteReplyInputDto>);
});

route('POST', '/schools/:id/diary/notes/:noteId/phone', (ctx) => {
  const o = open(ctx);
  const n = noteFor(o, ctx.params.noteId);
  guard(o);
  return informByPhone(o.x, n, (ctx.body ?? {}) as Partial<NotePhoneInputDto>);
});

/* ---------- overview and export ---------- */

route('GET', '/schools/:id/diary/overview/notes', (ctx) => overviewDto(open(ctx).x, { month: ctx.query.month, classId: ctx.query.classId, category: ctx.query.category, status: ctx.query.status, page: ctx.query.page }));

route('POST', '/schools/:id/diary/export/notes', (ctx) => {
  const o = open(ctx);
  const b = (ctx.body ?? {}) as { month?: string; classId?: string; category?: string; status?: string };
  return registerCsv(o.x, b);
});

/* ---------- templates ---------- */

route('GET', '/schools/:id/diary/templates', (ctx) => templatesDto(open(ctx).x));

route('POST', '/schools/:id/diary/templates', (ctx) => {
  const o = open(ctx);
  requireNotesPage(o.acc);
  guard(o);
  return createTemplate(o.x, (ctx.body ?? {}) as Partial<NoteTemplateInputDto>);
});

route('PUT', '/schools/:id/diary/templates/:templateId', (ctx) => {
  const o = open(ctx);
  requireNotesPage(o.acc);
  const t = o.c.db.noteTemplates.find((v) => v.id === ctx.params.templateId && v.schoolId === o.s.id);
  if (!t) throw notFound('This template was not found.');
  guard(o);
  return editTemplate(o.x, t, (ctx.body ?? {}) as Partial<NoteTemplateEditDto>);
});

/* ---------- the student page ---------- */

route('GET', '/schools/:id/diary/students/:studentId/notes', (ctx) => {
  const o = open(ctx);
  return studentNotesDto(o.x, ctx.params.studentId ?? '', ctx.query.yearId || undefined);
});

/** "Do not send notes" on a guardian (Flow 9 area): the Administrative Officer and the Principal. */
route('PUT', '/schools/:id/students/:sid/guardians/:gid/notes-block', (ctx) => {
  const o = open(ctx);
  if (!canBlockNotes(o.acc)) throw forbidden('NOT_ALLOWED', o.acc.kind === 'trust' ? TRUSTEE_NO_NOTES : 'Only the Administrative Officer and the Principal can change this.');
  const st = o.c.db.students.find((s) => s.id === ctx.params.sid && s.schoolId === o.s.id);
  if (!st) throw notFound('This student was not found.');
  const g = o.c.db.guardians.find((v) => v.id === ctx.params.gid && v.familyId === st.familyId);
  if (!g) throw notFound('This parent was not found.');
  const lock = schoolLock(o.c, o.s);
  if (lock) throw forbidden(lock.code, lock.message);
  return setNotesBlock(st, g, o.c.person, (ctx.body ?? {}) as Partial<NotesBlockInputDto>, ctx.now);
});

/* ---------- the parent ---------- */

function parentNoteFor(ctx: RequestCtx) {
  const p = parentOpen(ctx);
  const raw = noteOf(p.db, p.school.id, ctx.params.noteId);
  const st = raw ? p.children.find((c) => c.id === raw.studentId) : undefined;
  if (!st) throw notFound('This note was not found.');
  const g = parentGuardian(p.db, st, p.mobile);
  return { p, st, g, n: parentNote(p.db, p.school.id, st, g, ctx.params.noteId) };
}

route('GET', '/parent/diary/notes', (ctx) => {
  const p = parentOpen(ctx);
  const st = childOf(p, ctx.query.studentId);
  return parentListDto(p.db, p.school, st, parentGuardian(p.db, st, p.mobile), { page: ctx.query.page });
});

route('GET', '/parent/diary/notes/:noteId', (ctx) => {
  const { p, st, g, n } = parentNoteFor(ctx);
  return parentDetailDto(p.db, p.school, st, g, n, ctx.now);
});

route('POST', '/parent/diary/notes/:noteId/opened', (ctx) => {
  const { p, g, n } = parentNoteFor(ctx);
  markOpened(n, g, p.now);
  return { ok: true as const };
});

route('POST', '/parent/diary/notes/:noteId/acknowledge', (ctx) => {
  const { p, g, n } = parentNoteFor(ctx);
  return acknowledgeNote(p.db, n, g, p.now);
});

route('POST', '/parent/diary/notes/:noteId/replies', (ctx) => {
  const { p, g, n } = parentNoteFor(ctx);
  return replyToTeacher(p.db, n, g, (ctx.body ?? {}) as Partial<ParentReplyInputDto>, p.now);
});
