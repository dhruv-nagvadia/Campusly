import type {
  DefaulterRowDto,
  DefaultersDto,
  FineRuleDto,
  NoticeDto,
  NoticesDto,
  ReminderLogDto,
  ReminderLogRowDto,
  ReminderScheduleDto,
  RemindResultDto,
} from '@/api/dto/dues';
import type { RequestSentDto } from '@/api/dto/collection';
import { requestNo } from '@/domain/approvals';
import { addDaysIso, daysBetween } from '@/domain/academic';
import {
  BUCKETS,
  CHANNEL_ERROR,
  fineRuleErrors,
  inBucket,
  LOG_KINDS,
  MAX_NOTICES,
  NOTICE_LIMIT_ERROR,
  PAY_BY_ERROR,
  REMINDERS_ORDER_ERROR,
  REMINDERS_RANGE_ERROR,
  stepLabel,
  type Bucket,
  type LogKind,
} from '@/domain/dues';
import { rupeeText } from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import { maskMobile } from '@/lib/format';
import { fineRuleSchema, noticeLogSchema, remindSchema, scheduleSchema, waiveSchema } from '@/lib/validationDues';
import { openRequestOf, raiseRequest } from '../approvalService';
import { balanceOf, currentYear, dayOf, periodOf, studentName } from '../collectionService';
import type { AcademicYearRecord, MockDb } from '../db';
import { classNameOf, fineRuleOf, lastReminderOf, logNotices, overdueOf, remindByHand, runSchedule, scheduleOf } from '../duesService';
import { requireFee } from '../feeAccess';
import { creditOf } from '../feeService';
import { badRequest, HttpError, notFound } from '../http';
import { applyFinesSchool } from '../lateFineService';
import { route } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { open, type Ctx } from './collection';

/**
 * Flow 12b (screens 11 to 15): defaulters, demand notices, the late fine rule, the reminder schedule, the reminders log and the
 * waiver request. Reading is for everyone with collection access; reminders and notices are for `collect` roles; the amounts and
 * steps for the Accountant and the Principal; only the Principal switches the fine on or off.
 */

const NO_REMIND = 'Only the Cashier and the Accountant send reminders and notices.';
const NO_NOTICE = 'Only the Cashier and the Accountant can print notices.';
const CLOSED = 'This academic year is closed. Figures are read only.';
const PAGE = 25;
const LOG_PAGE = 50;

const labels: Record<string, string> = CLASS_LABELS;

function schoolYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  return currentYear(db, schoolId) ?? db.academicYears.filter((y) => y.schoolId === schoolId).sort((a, b) => b.start.localeCompare(a.start))[0];
}

const canOf = (x: Ctx, year: AcademicYearRecord | undefined): { remind: boolean; settings: boolean } => {
  const live = !!year && year.status !== 'closed';
  return { remind: x.acc.collect && live, settings: (x.acc.setup || x.acc.principal) && live };
};

const parentOf = (db: MockDb, familyId: string): { name: string; mobile: string } => {
  const gs = db.guardians.filter((g) => g.familyId === familyId);
  const g = gs.find((q) => q.primary) ?? gs[0];
  return { name: g?.name ?? '', mobile: g?.mobile ?? '' };
};

/* ---------- defaulters (screen 11) ---------- */

const csvIds = (v: string | undefined): string[] => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

route('GET', '/schools/:id/fees/defaulters', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const year = schoolYear(db, x.s.id);
  const rule = fineRuleOf(db, x.s);
  const empty: DefaultersDto = { year: null, rows: [], total: 0, ids: [], page: 1, pageSize: PAGE, totals: { children: 0, overdue: 0, fines: 0, remindersThisMonth: 0 }, classes: [], fineRuleOn: rule.enabled, can: canOf(x, year), reason: null };
  if (!year) return empty;
  const today = dayOf(ctx.now);
  if (year.status === 'current') applyFinesSchool(db, x.s.id, year.id, ctx.now);
  const all = overdueOf(db, x.s.id, year, today);
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const classId = ctx.query.classId ?? '';
  const bucket = (BUCKETS as readonly string[]).includes(ctx.query.bucket ?? '') ? (ctx.query.bucket as Bucket) : 'All';
  const min = Number(ctx.query.min ?? 0) || 0;
  const sort = ctx.query.sort ?? 'overdue';
  // amounts and days start with the largest, names and classes with A to Z; `dir` overrides
  const dir = ctx.query.dir === 'asc' ? 1 : ctx.query.dir === 'desc' ? -1 : sort === 'name' || sort === 'class' ? 1 : -1;
  const rows = all
    .map((f) => {
      const parent = parentOf(db, f.student.familyId);
      const cls = classNameOf(db, f.student.id, year.id, labels);
      return { f, parent, cls };
    })
    .filter(({ f, parent, cls }) => {
      if (classId && cls.id !== classId) return false;
      if (!inBucket(f.days, bucket)) return false;
      if (f.overdue < min) return false;
      if (q && !`${studentName(f.student)} ${f.student.admissionNo} ${parent.mobile}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      const by =
        sort === 'days' ? a.f.days - b.f.days : sort === 'name' ? studentName(a.f.student).localeCompare(studentName(b.f.student)) : sort === 'class' ? a.cls.name.localeCompare(b.cls.name, undefined, { numeric: true }) : a.f.overdue - b.f.overdue;
      return by * dir || studentName(a.f.student).localeCompare(studentName(b.f.student));
    });
  const page = Math.max(1, Number(ctx.query.page ?? 1) || 1);
  const monthStart = `${today.slice(0, 7)}-01`;
  const dto: DefaultersDto = {
    year: { id: year.id, name: year.name, status: year.status === 'closed' ? 'closed' : 'current' },
    rows: rows.slice((page - 1) * PAGE, page * PAGE).map(({ f, parent, cls }): DefaulterRowDto => {
      const last = lastReminderOf(db, x.s.id, f.student.id);
      return {
        studentId: f.student.id,
        name: studentName(f.student),
        admissionNo: f.student.admissionNo,
        className: cls.name,
        left: f.student.status !== 'active' && f.student.status !== 'detained',
        parentName: parent.name,
        parentMobile: parent.mobile ? maskMobile(parent.mobile) : '',
        overdue: f.overdue,
        fine: f.fine,
        credit: creditOf(db, f.student.id, year.id),
        oldestDue: f.oldestDue,
        days: f.days,
        chequePending: f.chequePending,
        lastReminder: last ? { at: last.at, label: last.kind === 'Scheduled' && last.step !== undefined ? stepLabel(last.step) : last.kind } : null,
      };
    }),
    total: rows.length,
    ids: rows.map((r) => r.f.student.id),
    page,
    pageSize: PAGE,
    totals: {
      children: all.length,
      overdue: all.reduce((n, f) => n + f.overdue, 0),
      fines: all.reduce((n, f) => n + f.fine, 0),
      remindersThisMonth: db.reminderLog.filter((l) => l.schoolId === x.s.id && l.result === 'Sent' && l.kind !== 'Demand notice' && dayOf(l.at) >= monthStart).length,
    },
    classes: [...new Map(all.map((f) => [classNameOf(db, f.student.id, year.id, labels).id, classNameOf(db, f.student.id, year.id, labels).name])).entries()]
      .filter(([cid]) => cid)
      .map(([cid, name]) => ({ id: cid, name }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    fineRuleOn: rule.enabled,
    can: canOf(x, year),
    reason: year.status === 'closed' ? CLOSED : null,
  };
  return dto;
});

route('POST', '/schools/:id/fees/defaulters/remind', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.collect, NO_REMIND);
  const year = currentYear(x.c.db, x.s.id);
  if (!year) throw badRequest('NO_YEAR', 'This school has no current academic year.');
  const body = validate(remindSchema, ctx.body);
  const r: RemindResultDto = remindByHand(x.c.db, x.s, year, body.studentIds, ctx.now, x.c.person, labels);
  return r;
});

route('POST', '/schools/:id/fees/exports', (ctx) => {
  const x = open(ctx);
  const body = (ctx.body ?? {}) as { what?: unknown; count?: unknown };
  const what = body.what === 'reminders' ? 'reminders' : 'defaulters';
  logEvent(`${what}_exported`, `${x.s.name}: ${typeof body.count === 'number' ? body.count : 0} rows`, x.c.person.id);
  return { count: typeof body.count === 'number' ? body.count : 0 };
});

/* ---------- demand notice (screen 12) ---------- */

function noticeLines(db: MockDb, studentId: string, yearId: string, today: string): NoticeDto['lines'] {
  return db.feeItems
    .filter((i) => i.studentId === studentId && i.yearId === yearId && i.due < today && balanceOf(i) > 0)
    .sort((a, b) => a.due.localeCompare(b.due) || a.instalment - b.instalment)
    .map((i) => ({ fee: i.source === 'opening' || i.source === 'adhoc' || i.source === 'service' ? (i.label ?? db.feeHeads.find((h) => h.id === i.headId)?.name ?? '') : (db.feeHeads.find((h) => h.id === i.headId)?.name ?? ''), period: periodOf(db, i), due: i.due, amount: balanceOf(i), fine: i.source === 'fine' }));
}

function noticesFor(x: Ctx, ids: string[], payBy: string, now: number): NoticesDto {
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  if (!year) throw badRequest('NO_YEAR', 'This school has no current academic year.');
  const today = dayOf(now);
  if (ids.length > MAX_NOTICES) throw badRequest('TOO_MANY', NOTICE_LIMIT_ERROR);
  if (payBy < today) throw badRequest('VALIDATION_ERROR', PAY_BY_ERROR, { payBy: PAY_BY_ERROR });
  applyFinesSchool(db, x.s.id, year.id, now);
  const facts = new Map(overdueOf(db, x.s.id, year, today, new Set(ids)).map((f) => [f.student.id, f]));
  const notices: NoticeDto[] = [];
  const dropped: string[] = [];
  for (const sid of ids) {
    const st = db.students.find((s) => s.id === sid && s.schoolId === x.s.id);
    if (!st) continue;
    const f = facts.get(sid);
    if (!f) {
      dropped.push(studentName(st));
      continue;
    }
    notices.push({
      studentId: sid,
      school: { name: x.s.name, address: [x.s.address, x.s.city].filter(Boolean).join(', '), phone: x.s.phone },
      date: today,
      parentName: parentOf(db, st.familyId).name,
      childName: studentName(st),
      className: classNameOf(db, sid, year.id, labels).name,
      admissionNo: st.admissionNo,
      lines: noticeLines(db, sid, year.id, today),
      total: f.overdue,
      credit: creditOf(db, sid, year.id),
    });
  }
  return { notices, dropped, payBy, printedBy: x.c.person.name };
}

route('GET', '/schools/:id/fees/defaulters/notices', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.collect, NO_NOTICE);
  const payBy = ctx.query.payBy ?? addDaysIso(dayOf(ctx.now), 7);
  return noticesFor(x, csvIds(ctx.query.ids), payBy, ctx.now);
});

route('POST', '/schools/:id/fees/defaulters/notices/log', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.collect, NO_NOTICE);
  const body = validate(noticeLogSchema, ctx.body);
  const set = noticesFor(x, body.studentIds, body.payBy, ctx.now);
  logNotices(x.c.db, x.s, set.notices.map((n) => ({ studentId: n.studentId, amount: n.total })), ctx.now, x.c.person);
  return { count: set.notices.length };
});

/* ---------- late fine rule and reminder schedule (screen 13) ---------- */

function fineRuleDto(x: Ctx, now: number): FineRuleDto {
  const { db } = x.c;
  const r = fineRuleOf(db, x.s);
  const year = currentYear(db, x.s.id);
  const live = !!year && year.status !== 'closed';
  const fines = year ? db.feeItems.filter((i) => i.source === 'fine' && i.yearId === year.id && db.students.find((s) => s.id === i.studentId)?.schoolId === x.s.id) : [];
  void now;
  return {
    enabled: r.enabled,
    type: r.type,
    amount: r.amount,
    graceDays: r.graceDays,
    cap: r.cap,
    startsOn: r.startsOn,
    updatedBy: r.updatedBy ?? null,
    updatedAt: r.updatedAt ?? null,
    charged: { count: fines.length, amount: fines.reduce((n, i) => n + i.amount, 0) },
    can: { edit: (x.acc.setup || x.acc.principal) && live, toggle: x.acc.principal && live },
    reason: !live ? CLOSED : x.acc.setup || x.acc.principal ? null : 'Only the Accountant and the Principal change the late fine.',
    toggleReason: x.acc.principal ? null : 'Only the Principal can turn late fines on or off.',
  };
}

route('GET', '/schools/:id/fees/fine-rule', (ctx) => fineRuleDto(open(ctx), ctx.now));

route('PUT', '/schools/:id/fees/fine-rule', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup || x.acc.principal, 'Only the Accountant and the Principal change the late fine.');
  const year = currentYear(x.c.db, x.s.id);
  if (!year || year.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', CLOSED);
  const body = validate(fineRuleSchema, ctx.body);
  const problems = fineRuleErrors(body);
  if (Object.keys(problems).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(problems)[0] ?? 'Check the fields.', problems);
  const rule = fineRuleOf(x.c.db, x.s);
  if (body.enabled !== rule.enabled && !x.acc.principal) throw new HttpError(403, 'NOT_ALLOWED', 'Only the Principal can turn late fines on or off.');
  const before = `${rule.enabled ? 'on' : 'off'} ${rule.type} ${rupeeText(rule.amount)} grace ${rule.graceDays} cap ${rule.cap === null ? 'none' : rupeeText(rule.cap)}`;
  Object.assign(rule, { enabled: body.enabled, type: body.type, amount: body.amount, graceDays: body.graceDays, cap: body.cap, startsOn: body.startsOn, updatedBy: x.c.person.name, updatedAt: ctx.now });
  logEvent('fine_rule_changed', `${x.s.name}: ${before} -> ${rule.enabled ? 'on' : 'off'} ${rule.type} ${rupeeText(rule.amount)} grace ${rule.graceDays} cap ${rule.cap === null ? 'none' : rupeeText(rule.cap)}`, x.c.person.id);
  return fineRuleDto(x, ctx.now);
});

function scheduleDto(x: Ctx): ReminderScheduleDto {
  const s = scheduleOf(x.c.db, x.s);
  const year = currentYear(x.c.db, x.s.id);
  const live = !!year && year.status !== 'closed';
  return {
    steps: s.steps.map((t) => ({ days: t.days, label: stepLabel(t.days), enabled: t.enabled })),
    channels: s.channels,
    lastRun: s.lastRunAt ? { at: s.lastRunAt, by: s.lastRunBy ?? '' } : null,
    can: { edit: (x.acc.setup || x.acc.principal) && live, run: x.acc.collect && live },
    reason: !live ? CLOSED : null,
  };
}

route('GET', '/schools/:id/fees/reminder-schedule', (ctx) => scheduleDto(open(ctx)));

route('PUT', '/schools/:id/fees/reminder-schedule', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup || x.acc.principal, 'Only the Accountant and the Principal change the reminders.');
  const body = validate(scheduleSchema, ctx.body);
  if (body.steps.some((s) => s.enabled) && !body.channels.some((c) => c.enabled)) throw badRequest('VALIDATION_ERROR', CHANNEL_ERROR, { channels: CHANNEL_ERROR });
  const s = scheduleOf(x.c.db, x.s);
  // the steps are fixed in this release: only the switches change, in the stored order
  s.steps = s.steps.map((t) => ({ days: t.days, enabled: body.steps.find((b) => b.days === t.days)?.enabled ?? t.enabled }));
  s.channels = s.channels.map((c) => ({ channel: c.channel, enabled: body.channels.find((b) => b.channel === c.channel)?.enabled ?? c.enabled }));
  s.updatedBy = x.c.person.name;
  s.updatedAt = ctx.now;
  logEvent('reminder_schedule_changed', `${x.s.name}: steps ${s.steps.filter((t) => t.enabled).map((t) => t.days).join(', ')}; channels ${s.channels.filter((c) => c.enabled).map((c) => c.channel).join(', ')}`, x.c.person.id);
  return scheduleDto(x);
});

route('POST', '/schools/:id/fees/reminders/run', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.collect, NO_REMIND);
  const year = currentYear(x.c.db, x.s.id);
  if (!year) throw badRequest('NO_YEAR', 'This school has no current academic year.');
  return runSchedule(x.c.db, x.s, year, ctx.now, x.c.person, labels);
});

/* ---------- reminders log (screen 15) ---------- */

route('GET', '/schools/:id/fees/reminders', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const today = dayOf(ctx.now);
  const to = ctx.query.to || today;
  const from = ctx.query.from || addDaysIso(to, -29);
  const base: ReminderLogDto = { rows: [], total: 0, page: 1, pageSize: LOG_PAGE, totals: { sent: 0, skipped: 0, notices: 0 }, from, to, problem: null };
  if (from > to) return { ...base, problem: REMINDERS_ORDER_ERROR };
  if (daysBetween(from, to) > 365) return { ...base, problem: REMINDERS_RANGE_ERROR };
  const year = schoolYear(db, x.s.id);
  const kind = (LOG_KINDS as readonly string[]).includes(ctx.query.kind ?? '') ? (ctx.query.kind as LogKind) : null;
  const result = ctx.query.result === 'Sent' || ctx.query.result === 'Skipped' ? ctx.query.result : null;
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const rows = db.reminderLog
    .filter((l) => l.schoolId === x.s.id && dayOf(l.at) >= from && dayOf(l.at) <= to && (!kind || l.kind === kind) && (!result || l.result === result))
    .map((l) => {
      const st = db.students.find((s) => s.id === l.studentId);
      return { l, st };
    })
    .filter(({ st }) => !q || (!!st && `${studentName(st)} ${st.admissionNo}`.toLowerCase().includes(q)))
    .sort((a, b) => b.l.at - a.l.at);
  const page = Math.max(1, Number(ctx.query.page ?? 1) || 1);
  const dto: ReminderLogDto = {
    rows: rows.slice((page - 1) * LOG_PAGE, page * LOG_PAGE).map(({ l, st }): ReminderLogRowDto => ({
      id: l.id,
      at: l.at,
      studentId: l.studentId,
      studentName: studentName(st),
      className: year ? classNameOf(db, l.studentId, year.id, labels).name : '',
      kind: l.kind,
      step: l.step ?? null,
      stepLabel: l.step !== undefined ? stepLabel(l.step) : '',
      channel: l.channel,
      result: l.result,
      reason: l.reason ?? '',
      amount: l.amount,
      by: l.by,
    })),
    total: rows.length,
    page,
    pageSize: LOG_PAGE,
    totals: { sent: rows.filter(({ l }) => l.result === 'Sent' && l.kind !== 'Demand notice').length, skipped: rows.filter(({ l }) => l.result === 'Skipped').length, notices: rows.filter(({ l }) => l.kind === 'Demand notice').length },
    from,
    to,
    problem: null,
  };
  return dto;
});

/* ---------- waive a late fine (screen 14) ---------- */

route('POST', '/schools/:id/fees/fines/:fid/waive', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup, 'Only the Accountant can ask for a waiver.');
  const { db } = x.c;
  const item = db.feeItems.find((i) => i.id === ctx.params.fid && i.source === 'fine');
  const st = item && db.students.find((s) => s.id === item.studentId && s.schoolId === x.s.id);
  if (!item || !st) throw notFound('This fine was not found.');
  const year = db.academicYears.find((y) => y.id === item.yearId);
  if (year?.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', CLOSED);
  const body = validate(waiveSchema, ctx.body);
  const left = balanceOf(item);
  if (left <= 0) throw new HttpError(409, 'FINE_PAID', 'This fine is paid. Use a refund if money must go back.');
  if (body.amount > left) throw badRequest('VALIDATION_ERROR', `Enter an amount from 1 to ${Math.floor(left / 100)}.`, { amount: `Enter an amount from 1 to ${Math.floor(left / 100)}.` });
  if (openRequestOf(db, 'fine', item.id)) throw new HttpError(409, 'REQUEST_OPEN', 'A waiver request for this fine is already waiting.');
  const req = raiseRequest(
    db,
    {
      orgId: x.s.orgId,
      action: 'fine_waiver',
      schoolId: x.s.id,
      recordKind: 'fine',
      recordId: item.id,
      amount: body.amount,
      title: `Waive late fine ${rupeeText(body.amount)} · ${studentName(st)}`,
      detail: body.reason,
      maker: x.c.person,
      payload: { itemId: item.id, studentId: st.id, yearId: item.yearId, amount: body.amount, reason: body.reason },
    },
    ctx.now,
    x.c.today,
  );
  logEvent('fine_waiver_requested', `${requestNo(req.seq)} ${rupeeText(body.amount)}`, x.c.person.id);
  const dto: RequestSentDto = { requestId: req.id, no: requestNo(req.seq) };
  return dto;
});

