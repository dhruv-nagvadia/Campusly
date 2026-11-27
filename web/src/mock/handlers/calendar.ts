import type {
  CalendarCancelInputDto,
  CalendarEntryInputDto,
  CalendarEntryUpdateInputDto,
  CalendarExportInputDto,
  CalendarPreviewInputDto,
  CalendarVisibilityInputDto,
  PublishSourcesInputDto,
} from '@/api/dto/calendar';
import { CAL_MSG } from '@/domain/calendar';
import { calendarAccess } from '../calendarAccess';
import { dayOf, type CalX } from '../calendarCore';
import { cancelEntry, createEntry, deleteEntry, needWrite, previewChange, publishSources, setVisibility, updateEntry } from '../calendarService';
import { entryDetailDto, exportDto, linkChoicesDto, parentCalendarDto, schoolCalendarDto, sourcesDto } from '../calendarViews';
import { canSeeCircular, circularAccess } from '../circularAccess';
import { releaseDue } from '../circularService';
import { getDb } from '../db';
import { forbidden, notFound } from '../http';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { schoolLock } from './academicYears';
import { caller, findSchool } from './schools';

/**
 * Flow 14a-3 routes: the school calendar for staff (a15, a15b, a16) and the parent calendar (a17). Contract: src/api/endpoints/calendar.ts.
 * Rules: calendarService.ts (changes), calendarViews.ts (answers). The fixed paths are registered before `/:eid`.
 */

interface Open {
  x: CalX;
}

function open(ctx: RequestCtx): Open {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (a && (a.kind === 'parent' || a.kind === 'student')) throw forbidden('NOT_ALLOWED', CAL_MSG.noPage);
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const cir = circularAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, s);
  const lock = schoolLock(c, s);
  const x: CalX = {
    db: c.db,
    school: s,
    person: c.person,
    acc: calendarAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }),
    now: ctx.now,
    today: c.today,
    lock: lock?.message ?? null,
    canSeeCircular: (circ) => canSeeCircular(c.db, cir, circ),
  };
  return { x };
}

/** A change: the role first, then the school lock (archived, suspended, payment stopped). */
function change(ctx: RequestCtx): CalX {
  const { x } = open(ctx);
  needWrite(x);
  const lock = schoolLock(caller(ctx), x.school);
  if (lock) throw forbidden(lock.code, lock.message);
  return x;
}

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const base = '/schools/:id/communication/calendar';
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;

/* ---------- fixed paths first ---------- */

route('GET', base, (ctx) => {
  const { x } = open(ctx);
  releaseDue(x.db, x.school, ctx.now);
  return schoolCalendarDto(x, { yearId: q(ctx, 'yearId'), month: q(ctx, 'month'), type: q(ctx, 'type'), classId: q(ctx, 'classId'), visibility: q(ctx, 'visibility'), q: q(ctx, 'q') });
});

route('GET', `${base}/sources`, (ctx) => sourcesDto(open(ctx).x, { yearId: q(ctx, 'yearId'), state: q(ctx, 'state'), source: q(ctx, 'source'), q: q(ctx, 'q') }));

route('GET', `${base}/link-choices`, (ctx) => {
  const { x } = open(ctx);
  needWrite(x);
  return linkChoicesDto(x, { kind: q(ctx, 'kind'), yearId: q(ctx, 'yearId'), entryId: q(ctx, 'entryId'), q: q(ctx, 'q') });
});

route('POST', `${base}/preview`, (ctx) => previewChange(change(ctx), body<CalendarPreviewInputDto>(ctx)));

route('POST', `${base}/publish-sources`, (ctx) => publishSources(change(ctx), body<PublishSourcesInputDto>(ctx)));

route('POST', `${base}/export`, (ctx) => exportDto(open(ctx).x, body<CalendarExportInputDto>(ctx)));

route('POST', base, (ctx) => createEntry(change(ctx), body<CalendarEntryInputDto>(ctx)));

/* ---------- one entry ---------- */

route('GET', `${base}/:eid`, (ctx) => entryDetailDto(open(ctx).x, ctx.params.eid));

route('PUT', `${base}/:eid`, (ctx) => updateEntry(change(ctx), ctx.params.eid, body<CalendarEntryUpdateInputDto>(ctx)));

route('POST', `${base}/:eid/visibility`, (ctx) => setVisibility(change(ctx), ctx.params.eid, body<CalendarVisibilityInputDto>(ctx)));

route('POST', `${base}/:eid/cancel`, (ctx) => cancelEntry(change(ctx), ctx.params.eid, body<CalendarCancelInputDto>(ctx)));

route('DELETE', `${base}/:eid`, (ctx) => deleteEntry(change(ctx), ctx.params.eid, q(ctx, 'scope')));

/* ---------- the parent ---------- */

route('GET', '/parent/calendar', (ctx) => {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_ALLOWED', CAL_MSG.noPage);
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  releaseDue(db, school, ctx.now);
  const children = childrenOfParent(db, school, person.mobile, a.studentId);
  return parentCalendarDto({ db, school, children, now: ctx.now, today: dayOf(ctx.now) }, { month: q(ctx, 'month'), childId: q(ctx, 'childId') });
});
