import { requestNo } from '@/domain/approvals';
import {
  daysOverdue,
  defaultChannels,
  defaultFineRule,
  defaultSteps,
  reminderText,
  stepToSend,
  type LogChannel,
  type LogKind,
  type ReminderChannel,
} from '@/domain/dues';
import { rupeeText } from '@/domain/fees';
import { formatDate } from '@/lib/format';
import { id } from '@/lib/ids';
import { registerAction } from './approvalService';
import { addLedger, balanceOf, currentYear, dayOf, parentMobile, studentName } from './collectionService';
import type { AcademicYearRecord, FeeItemRecord, FineRuleRecord, MockDb, PersonRecord, ReminderLogRecord, ReminderScheduleRecord, SchoolRecord, StudentRecord } from './db';
import { HttpError } from './http';
import { logEvent, sendMessage } from './services';

/**
 * Flow 12b building blocks for the mock handlers: the school's fine rule and reminder schedule, who is overdue, reminders (by hand
 * and by schedule), the log, demand notice lines and the effect of an approved fine waiver. Rules are in src/domain/dues.ts; the fine
 * itself is charged in lateFineService.ts. Nothing here knows about HTTP routes.
 */

/* ---------- settings rows ---------- */

export function fineRuleOf(db: MockDb, school: SchoolRecord): FineRuleRecord {
  let r = db.fineRules.find((x) => x.schoolId === school.id);
  if (!r) {
    const year = currentYear(db, school.id);
    r = { id: id('fru'), orgId: school.orgId, schoolId: school.id, ...defaultFineRule(year?.start ?? `${dayOf(Date.now()).slice(0, 4)}-04-01`) };
    db.fineRules.push(r);
  }
  return r;
}

export function scheduleOf(db: MockDb, school: SchoolRecord): ReminderScheduleRecord {
  let r = db.reminderSchedules.find((x) => x.schoolId === school.id);
  if (!r) {
    r = { id: id('rsc'), orgId: school.orgId, schoolId: school.id, steps: defaultSteps(), channels: defaultChannels() };
    db.reminderSchedules.push(r);
  }
  return r;
}

/* ---------- who is overdue ---------- */

export interface OverdueFacts {
  student: StudentRecord;
  overdue: number;
  fine: number;
  oldestDue: string;
  days: number;
  chequePending: boolean;
}

const chequePendingOf = (db: MockDb, studentId: string, yearId: string): boolean =>
  db.receipts.some((r) => r.studentId === studentId && r.yearId === yearId && r.status === 'Valid' && !!r.chequeId && db.cheques.find((c) => c.id === r.chequeId)?.status !== 'Cleared');

/** Children of the school with something past due on `today`. A child that left is included while a balance is open. */
export function overdueOf(db: MockDb, schoolId: string, year: AcademicYearRecord, today: string, only?: ReadonlySet<string>): OverdueFacts[] {
  const enrolled = new Set(db.enrolments.filter((e) => e.schoolId === schoolId && e.yearId === year.id).map((e) => e.studentId));
  const by = new Map<string, FeeItemRecord[]>();
  for (const i of db.feeItems) {
    if (i.yearId !== year.id || !enrolled.has(i.studentId) || (only && !only.has(i.studentId)) || i.due >= today || balanceOf(i) <= 0) continue;
    by.set(i.studentId, [...(by.get(i.studentId) ?? []), i]);
  }
  const out: OverdueFacts[] = [];
  for (const [studentId, list] of by) {
    const student = db.students.find((s) => s.id === studentId);
    if (!student) continue;
    const oldestDue = list.reduce((d, i) => (i.due < d ? i.due : d), (list[0] as FeeItemRecord).due);
    out.push({
      student,
      overdue: list.reduce((n, i) => n + balanceOf(i), 0),
      fine: list.filter((i) => i.source === 'fine').reduce((n, i) => n + balanceOf(i), 0),
      oldestDue,
      days: daysOverdue(oldestDue, today),
      chequePending: chequePendingOf(db, studentId, year.id),
    });
  }
  return out;
}

export const classNameOf = (db: MockDb, studentId: string, yearId: string, labels: Record<string, string>): { id: string; name: string } => {
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId);
  const cls = en && db.classes.find((k) => k.id === en.classId);
  return { id: cls?.id ?? '', name: cls ? (labels[cls.key] ?? '') : '' };
};

/* ---------- the log ---------- */

function logTo(db: MockDb, school: SchoolRecord, e: Omit<ReminderLogRecord, 'id' | 'orgId' | 'schoolId'>): ReminderLogRecord {
  const rec: ReminderLogRecord = { id: id('rlg'), orgId: school.orgId, schoolId: school.id, ...e };
  db.reminderLog.unshift(rec);
  return rec;
}

export const lastReminderOf = (db: MockDb, schoolId: string, studentId: string): ReminderLogRecord | undefined =>
  db.reminderLog.find((l) => l.schoolId === schoolId && l.studentId === studentId && l.result === 'Sent' && l.kind !== 'Demand notice');

/** First channel that works for this parent: the App needs a Parent app sign-in (not in the mock), so WhatsApp, then SMS. */
function channelFor(db: MockDb, st: StudentRecord, order: readonly { channel: ReminderChannel; enabled: boolean }[]): { channel: ReminderChannel; mobile: string } | { problem: string } {
  const on = order.filter((c) => c.enabled && c.channel !== 'App');
  if (on.length === 0) return { problem: 'No channel is on.' };
  const mobile = parentMobile(db, st);
  if (!mobile) return { problem: 'No mobile number.' };
  return { channel: (on[0] as { channel: ReminderChannel }).channel, mobile };
}

const send = (channel: ReminderChannel, mobile: string, text: string): void => {
  if (channel === 'WhatsApp') sendMessage('whatsapp', mobile, text);
  else if (channel === 'SMS') sendMessage('sms', mobile, text);
};

const textFor = (st: StudentRecord, className: string, amount: number, oldestDue: string, today: string): string =>
  reminderText({ child: studentName(st), className, amount, oldestDue, today }, rupeeText, formatDate);

/** Reminders by hand from the defaulters list: one message per child. */
export function remindByHand(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, ids: readonly string[], now: number, actor: PersonRecord, labels: Record<string, string>): { sent: number; skipped: number } {
  const today = dayOf(now);
  const schedule = scheduleOf(db, school);
  const facts = new Map(overdueOf(db, school.id, year, today, new Set(ids)).map((f) => [f.student.id, f]));
  let sent = 0;
  let skipped = 0;
  for (const sid of new Set(ids)) {
    const st = db.students.find((s) => s.id === sid && s.schoolId === school.id);
    if (!st) continue;
    const f = facts.get(sid);
    const base = { studentId: sid, at: now, kind: 'Sent by hand' as LogKind, amount: f?.overdue ?? 0, keys: [] as string[], by: actor.name };
    const skip = (reason: string): void => {
      logTo(db, school, { ...base, channel: 'WhatsApp', result: 'Skipped', reason });
      skipped += 1;
    };
    if (!f) {
      skip('Nothing overdue now.');
      continue;
    }
    const last = lastReminderOf(db, school.id, sid);
    if (last && dayOf(last.at) === today) {
      skip('Already reminded today.');
      continue;
    }
    const ch = channelFor(db, st, schedule.channels);
    if ('problem' in ch) {
      skip(ch.problem);
      continue;
    }
    send(ch.channel, ch.mobile, textFor(st, classNameOf(db, sid, year.id, labels).name, f.overdue, f.oldestDue, today));
    logTo(db, school, { ...base, channel: ch.channel, result: 'Sent' });
    sent += 1;
  }
  logEvent('reminders_sent', `${school.name}: ${sent} sent, ${skipped} skipped, by hand`, actor.id);
  return { sent, skipped };
}

/** The reminder schedule for today (screen 13, "Send due reminders now"). A step is sent once per child and due date. */
export function runSchedule(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, now: number, actor: PersonRecord, labels: Record<string, string>): { sent: number; skipped: number; students: number } {
  const today = dayOf(now);
  const schedule = scheduleOf(db, school);
  const sentKeys = new Set(db.reminderLog.filter((l) => l.schoolId === school.id && l.result === 'Sent').flatMap((l) => l.keys));
  const enrolled = new Set(db.enrolments.filter((e) => e.schoolId === school.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained')).map((e) => e.studentId));
  const by = new Map<string, Map<string, number>>();
  for (const i of db.feeItems) {
    if (i.yearId !== year.id || !enrolled.has(i.studentId) || balanceOf(i) <= 0) continue;
    const dues = by.get(i.studentId) ?? new Map<string, number>();
    dues.set(i.due, (dues.get(i.due) ?? 0) + balanceOf(i));
    by.set(i.studentId, dues);
  }
  let sent = 0;
  let skipped = 0;
  for (const [sid, dues] of by) {
    const st = db.students.find((s) => s.id === sid);
    if (!st) continue;
    const due: { due: string; step: number; amount: number }[] = [];
    for (const [d, amount] of [...dues].sort((a, b) => a[0].localeCompare(b[0]))) {
      const done = new Set(schedule.steps.filter((s) => sentKeys.has(`${sid}|${d}|${s.days}`)).map((s) => s.days));
      const step = stepToSend(schedule.steps, d, today, done);
      if (step !== null) due.push({ due: d, step, amount });
    }
    if (due.length === 0) continue;
    const first = due[0] as { due: string; step: number; amount: number };
    const amount = due.reduce((n, d) => n + d.amount, 0);
    const keys = due.map((d) => `${sid}|${d.due}|${d.step}`);
    const base = { studentId: sid, at: now, kind: 'Scheduled' as LogKind, step: first.step, amount, by: 'System' };
    const ch = channelFor(db, st, schedule.channels);
    if ('problem' in ch) {
      logTo(db, school, { ...base, channel: 'WhatsApp', result: 'Skipped', reason: ch.problem, keys: [] });
      skipped += 1;
      continue;
    }
    send(ch.channel, ch.mobile, textFor(st, classNameOf(db, sid, year.id, labels).name, amount, first.due, today));
    logTo(db, school, { ...base, channel: ch.channel, result: 'Sent', keys });
    sent += 1;
  }
  schedule.lastRunAt = now;
  schedule.lastRunBy = actor.name;
  logEvent('reminders_run', `${school.name}: ${sent} sent, ${skipped} skipped`, actor.id);
  return { sent, skipped, students: sent + skipped };
}

/** One Notice entry per child when the notices are printed. */
export function logNotices(db: MockDb, school: SchoolRecord, entries: { studentId: string; amount: number }[], now: number, actor: PersonRecord): void {
  for (const e of entries) logTo(db, school, { studentId: e.studentId, at: now, kind: 'Demand notice', channel: 'Printed' as LogChannel, result: 'Sent', amount: e.amount, keys: [], by: actor.name });
  logEvent('demand_notice_printed', `${school.name}: ${entries.length} notices`, actor.id);
}

/* ---------- approval effect: waive a late fine ---------- */

const tell = (db: MockDb, personId: string | undefined, text: string): void => {
  const p = personId ? db.people.find((x) => x.id === personId) : undefined;
  if (p?.mobile) sendMessage('sms', p.mobile, text);
};

registerAction('fine_waiver', {
  apply(db, req, now, actor) {
    const item = db.feeItems.find((i) => i.id === req.recordId && i.source === 'fine');
    if (!item) throw new HttpError(409, 'CANNOT_APPLY', 'This fine no longer exists. Reject the request.');
    const left = balanceOf(item);
    if (left <= 0) throw new HttpError(409, 'CANNOT_APPLY', 'This fine is paid now. Reject the request.');
    const amount = Math.min(Number(req.payload?.amount ?? 0), left);
    item.concession += amount;
    item.requestId = req.id;
    addLedger(db, { studentId: item.studentId, yearId: item.yearId, at: now, kind: 'Waiver', detail: `Late fine waived · ${String(req.payload?.reason ?? '')}`.trim(), amount: -amount, effect: -amount, ref: { kind: 'request', id: req.id }, by: actor.name });
    logEvent('fine_waived', `${requestNo(req.seq)} ${rupeeText(amount)}`, actor.id);
    tell(db, req.makerId, `${requestNo(req.seq)}: the waiver of the late fine was approved.`);
    const st = db.students.find((s) => s.id === item.studentId);
    const mobile = st ? parentMobile(db, st) : undefined;
    if (st && mobile) sendMessage('sms', mobile, `A late fine of ${rupeeText(amount)} was waived for ${studentName(st)}.`);
  },
});

