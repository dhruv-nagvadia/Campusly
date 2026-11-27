import { behaviourCsv, behaviourLogDto, studentBehaviourDto } from '../diaryBehaviour';
import { notesHomeDto } from '../diaryNotesHome';
import { route } from '../server';
import { open } from './diary';

/**
 * Flow 14b-III routes: the behaviour log (b20), its CSV, the points of one student by term (the Flow 15 report card hook) and the Home figures of
 * notes to parents (b21). Contract: src/api/endpoints/diaryBehaviour.ts and the brief section 22. Rules: diaryBehaviour.ts, diaryNotesHome.ts.
 * Points are staff only: every route answers 403 `NOT_ALLOWED` to a role that may not read them and 403 `LOG_OFF` when the Principal switched
 * the log off; the Trustee is refused like on every notes call (14b-II B1).
 */

route('GET', '/schools/:id/diary/behaviour', (ctx) => behaviourLogDto(open(ctx).x, { yearId: ctx.query.yearId, classId: ctx.query.classId, divisionId: ctx.query.divisionId, termId: ctx.query.termId, month: ctx.query.month }));

route('POST', '/schools/:id/diary/export/behaviour', (ctx) => {
  const o = open(ctx);
  const b = (ctx.body ?? {}) as { yearId?: string; classId?: string; divisionId?: string; termId?: string; month?: string };
  return behaviourCsv(o.x, b);
});

route('GET', '/schools/:id/diary/students/:studentId/behaviour', (ctx) => studentBehaviourDto(open(ctx).x, ctx.params.studentId ?? '', ctx.query.termId || undefined));

route('GET', '/schools/:id/diary/home/notes', (ctx) => notesHomeDto(open(ctx).x));
