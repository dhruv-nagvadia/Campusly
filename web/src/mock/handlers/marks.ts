import type {
  MarkImportInputDto,
  MarkSendBackInputDto,
  MarkSheetSaveInputDto,
  MarksChangeInputDto,
  MarksDeadlineInputDto,
  MarksExportInputDto,
  MarksGraceInputDto,
  MarksGraceRemoveInputDto,
  MarksLockInputDto,
  MarksOpenInputDto,
  MarksSettingsInputDto,
  MarksUnlockInputDto,
} from '@/api/dto/marks';
import { MARKS_ERRORS, MARKS_TEXTS } from '@/domain/marks';
import { denied as examDenied } from '../examCore';
import { forbidden, notFound } from '../http';
import { marksAccess, readsProgress } from '../marksAccess';
import { divisionLabel, examOf, marksLock, roleOnSheet, sheetById, subjectNameOf, type MarksX } from '../marksCore';
import { requestMarksChange } from '../marksChange';
import { lockMarks, lockPreviewDto, unlockMarks } from '../marksLocks';
import { giveGrace, moderationDto, removeGrace } from '../marksModeration';
import { registerDto } from '../marksRegister';
import { releaseMarksReminders } from '../marksReminders';
import { saveSettings, settingsDto } from '../marksSettingsService';
import { extendMarksDeadline, exportMarks, openMarksEntry, runReminders } from '../marksService';
import { importMarkSheet, importTemplate, saveMarkSheet, sendBackMarkSheet } from '../marksSave';
import { canSeeExam, classViewDto, examChoice, historyDto, homeDto, myMarksDto, openPreviewDto, progressDto, sheetDto } from '../marksViews';
import { getDb } from '../db';
import { requireSession, route, type RequestCtx } from '../server';
import { caller, findSchool } from './schools';

/**
 * Flow 15b-1 routes: marks entry. Every path is under `/schools/:id/marks` (not under `/exams`, so `/exams/:eid` of 15a never reads `marks` as an exam id).
 * Fixed paths are registered before `/sheets/:sid`. A role with no marks rights answers 403 `NOT_ALLOWED`; a sheet or exam the caller may not see answers
 * 404 (same text as "missing"). The first read after the reminder time releases the day's reminders (D24). Contract: src/api/endpoints/marks.ts.
 */

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;
const num = (ctx: RequestCtx, k: string): number | undefined => {
  const n = Number(ctx.query[k]);
  return ctx.query[k] && Number.isFinite(n) ? n : undefined;
};
const p = (ctx: RequestCtx, k: string): string => ctx.params[k] ?? '';
const missing = () => notFound(MARKS_ERRORS.NOT_FOUND.message);

function open(ctx: RequestCtx): MarksX {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || (a.kind !== 'school' && a.kind !== 'trust')) throw examDenied();
  const c = caller(ctx);
  const school = findSchool(c, ctx.params.id);
  const acc = marksAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, school);
  if (!acc) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  return { db: c.db, school, person: c.person, acc, now: ctx.now, today: c.today, lock: marksLock(c.db, school, ctx.now) };
}

/** A read that may release the day's reminders first (progress, My marks entry, Home). */
function openReleasing(ctx: RequestCtx): MarksX {
  const x = open(ctx);
  releaseMarksReminders(x.db, x.school.id, x.now);
  return x;
}

function sheetOf(x: MarksX, sid: string) {
  const s = sheetById(x.db, x.school.id, sid);
  const e = s ? examOf(x.db, x.school.id, s.examId) : undefined;
  if (!s || !e) throw missing();
  return { s, e };
}

/** The sheet for a read of its grid: the owner, the exam cell inside its scope and the class teacher; a teacher of another sheet gets NOT_ALLOTTED, the exam cell outside its scope a 404. */
function readableSheet(x: MarksX, sid: string) {
  const { s, e } = sheetOf(x, sid);
  if (x.acc.kind === 'trustee' || x.acc.kind === 'office') throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  if (!roleOnSheet(x, e, s).sees) {
    if (x.acc.cell) throw missing();
    throw forbidden('NOT_ALLOTTED', MARKS_TEXTS.notAllotted(divisionLabel(x.db, s.divisionId), subjectNameOf(x.db, s.subjectId)));
  }
  return { s, e };
}

/** The sheet for a write: the refusal (read only, not allotted, out of scope) is the service's. */
const writableSheet = sheetOf;

/** An exam for a read: one the caller may not see answers 404; a role without access to the board is refused first. */
function examFor(x: MarksX, eid: string) {
  if (!readsProgress(x.acc)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  const e = examOf(x.db, x.school.id, eid);
  if (!e || !canSeeExam(x, e)) throw missing();
  return e;
}

/** An exam for a write: the refusal (read only, not allowed, out of scope) is the service's; only a missing exam is a 404. */
function examForWrite(x: MarksX, eid: string) {
  const e = examOf(x.db, x.school.id, eid);
  if (!e) throw missing();
  return e;
}

const M = '/schools/:id/marks';

route('GET', `${M}/progress`, (ctx) => progressDto(openReleasing(ctx), { examId: q(ctx, 'examId'), classId: q(ctx, 'classId'), page: num(ctx, 'page'), status: q(ctx, 'status'), all: q(ctx, 'all') === 'true' }));
route('GET', `${M}/home`, (ctx) => homeDto(openReleasing(ctx)));
route('GET', `${M}/mine`, (ctx) => myMarksDto(openReleasing(ctx), { examId: q(ctx, 'examId') }));
route('POST', `${M}/reminders/run`, (ctx) => runReminders(open(ctx)));
route('POST', `${M}/export`, (ctx) => exportMarks(open(ctx), body<MarksExportInputDto>(ctx)));

route('GET', `${M}/exams/:eid/open-preview`, (ctx) => {
  const x = open(ctx);
  return openPreviewDto(x, examFor(x, p(ctx, 'eid')));
});
route('POST', `${M}/exams/:eid/open`, (ctx) => {
  const x = open(ctx);
  return openMarksEntry(x, examForWrite(x, p(ctx, 'eid')), body<MarksOpenInputDto>(ctx));
});
route('PUT', `${M}/exams/:eid/deadline`, (ctx) => {
  const x = open(ctx);
  return extendMarksDeadline(x, examForWrite(x, p(ctx, 'eid')), body<MarksDeadlineInputDto>(ctx));
});

route('GET', `${M}/exams/:eid/lock-preview`, (ctx) => {
  const x = open(ctx);
  const e = examFor(x, p(ctx, 'eid'));
  return lockPreviewDto(x, e, examChoice(x, e));
});
route('POST', `${M}/exams/:eid/lock`, (ctx) => {
  const x = open(ctx);
  return lockMarks(x, examForWrite(x, p(ctx, 'eid')), body<MarksLockInputDto>(ctx));
});
route('POST', `${M}/exams/:eid/unlock`, (ctx) => {
  const x = open(ctx);
  return unlockMarks(x, examForWrite(x, p(ctx, 'eid')), body<MarksUnlockInputDto>(ctx));
});

route('GET', `${M}/moderation`, (ctx) => moderationDto(open(ctx), { examId: q(ctx, 'examId'), classId: q(ctx, 'classId') }));
route('POST', `${M}/moderation/grace`, (ctx) => {
  const x = open(ctx);
  const input = body<MarksGraceInputDto>(ctx);
  return giveGrace(x, examForWrite(x, String(input.examId ?? '')), input);
});
route('DELETE', `${M}/moderation/grace/:gid`, (ctx) => {
  const x = open(ctx);
  const g = x.db.markGrace.find((v) => v.id === p(ctx, 'gid') && v.schoolId === x.school.id);
  if (!g) throw missing();
  return removeGrace(x, examForWrite(x, g.examId), g.id, body<MarksGraceRemoveInputDto>(ctx));
});
route('GET', `${M}/register`, (ctx) => registerDto(open(ctx), { examId: q(ctx, 'examId'), divisionId: q(ctx, 'divisionId') }));
route('GET', `${M}/settings`, (ctx) => settingsDto(open(ctx)));
route('PUT', `${M}/settings`, (ctx) => saveSettings(open(ctx), body<MarksSettingsInputDto>(ctx)));

route('GET', `${M}/divisions/:did/class-view`, (ctx) => classViewDto(open(ctx), p(ctx, 'did'), q(ctx, 'examId')));

route('GET', `${M}/sheets/:sid/history`, (ctx) => {
  const x = open(ctx);
  const { s, e } = readableSheet(x, p(ctx, 'sid'));
  return historyDto(x, e, s, num(ctx, 'page') ?? 1);
});
route('POST', `${M}/sheets/:sid/change-request`, (ctx) => {
  const x = open(ctx);
  const { s, e } = readableSheet(x, p(ctx, 'sid'));
  return requestMarksChange(x, e, s, body<MarksChangeInputDto>(ctx));
});
route('GET', `${M}/sheets/:sid/import-template`, (ctx) => {
  const x = open(ctx);
  const { s, e } = writableSheet(x, p(ctx, 'sid'));
  return importTemplate(x, e, s);
});
route('POST', `${M}/sheets/:sid/import`, (ctx) => {
  const x = open(ctx);
  const { s, e } = writableSheet(x, p(ctx, 'sid'));
  return importMarkSheet(x, e, s, body<MarkImportInputDto>(ctx));
});
route('POST', `${M}/sheets/:sid/send-back`, (ctx) => {
  const x = open(ctx);
  const { s, e } = writableSheet(x, p(ctx, 'sid'));
  return sendBackMarkSheet(x, e, s, body<MarkSendBackInputDto>(ctx));
});
route('GET', `${M}/sheets/:sid`, (ctx) => {
  const x = open(ctx);
  const { s, e } = readableSheet(x, p(ctx, 'sid'));
  return sheetDto(x, e, s);
});
route('PUT', `${M}/sheets/:sid`, (ctx) => {
  const x = open(ctx);
  const { s, e } = writableSheet(x, p(ctx, 'sid'));
  return saveMarkSheet(x, e, s, body<MarkSheetSaveInputDto>(ctx));
});
