import { payUpTo, receiptCounts, type PayMode } from '@/domain/collection';
import { joinedInYear, toPaise } from '@/domain/fees';
import { id } from '@/lib/ids';
import { decide, raiseRequest } from './approvalService';
import { balanceOf, bounceCheque, dayOf, openLinesOf, postPayment, studentName, type PayLineInput } from './collectionService';
import type { MockDb, PersonRecord, ReceiptRecord } from './db';
import { overdueOf } from './duesService';
import { ensureBilled } from './feeService';

/**
 * Demo data of flow 12a. Demo School Bopal gets a few weeks of counter collection: receipts by the Cashier and the Accountant in
 * every mode, one cheque in each state, a receipt waiting for a cancel decision and a cancelled one, two refunds, an ad-hoc charge
 * waiting for the Principal, and closed days (one with a cash difference). The two newest days stay open.
 */

const DAY = 86_400_000;
const MODES: { mode: PayMode; reference: string }[] = [
  { mode: 'Cash', reference: '' },
  { mode: 'UPI', reference: 'family@okhdfc' },
  { mode: 'Card', reference: '4321' },
  { mode: 'Bank transfer', reference: 'NEFT88123456' },
];

export function seedCollection(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const cur = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const person = (pid: string): PersonRecord | undefined => db.people.find((p) => p.id === pid);
  const hiral = person('per_hiral');
  const rakesh = person('per_rakesh');
  const kiran = person('per_kiran');
  if (!school || !cur || !hiral || !rakesh || !kiran) return;

  const enrolled = db.enrolments
    .filter((e) => e.schoolId === school.id && e.yearId === cur.id && e.status === 'active')
    .map((e) => ({ e, s: db.students.find((s) => s.id === e.studentId) }))
    .filter((x): x is { e: typeof x.e; s: NonNullable<typeof x.s> } => !!x.s)
    .sort((a, b) => a.s.admissionNo.localeCompare(b.s.admissionNo));

  const pay = (studentId: string, daysAgo: number, mode: PayMode, reference: string, actor: PersonRecord, upTo = 1, only?: number, cheque?: { number: string; bank: string }) => {
    ensureBilled(db, studentId, cur.id, now);
    const lines = payUpTo(openLinesOf(db, studentId, cur.id), upTo);
    const picked: PayLineInput[] = lines.slice(0, only ?? lines.length).map((l) => ({ itemId: l.id, pay: l.pay, balance: l.pay }));
    if (picked.length === 0) return undefined;
    // spread the receipts over the working hours: today's stay within the last two hours so they never fall on another day
    const hour = daysAgo === 0 ? 0 : (studentId.charCodeAt(studentId.length - 1) % 6) * 3_600_000;
    const at = now - daysAgo * DAY - hour - (studentId.charCodeAt(studentId.length - 2) % 11) * 600_000;
    try {
      return postPayment(
        db,
        { school, year: cur, lines: picked, mode, reference, remark: '', useCredit: true, source: 'Counter', key: id('key'), ...(cheque ? { cheque: { ...cheque, date: dayOf(at) } } : {}), actor },
        at,
      );
    } catch {
      return undefined;
    }
  };

  /* ---------- everyday collection ---------- */

  const spread = enrolled.filter((_, n) => n % 12 === 0).slice(0, 40);
  spread.forEach((x, n) => {
    const m = MODES[n % MODES.length] as { mode: PayMode; reference: string };
    // every seventh child pays only the first line (a part payment of the instalment)
    pay(x.s.id, n % 9, m.mode, m.reference, n % 3 === 0 ? rakesh : hiral, 1, n % 7 === 6 ? 1 : undefined);
  });

  /* ---------- cheques in every state ---------- */

  const chequeStudents = enrolled.filter((_, n) => n % 12 === 5).slice(0, 4);
  const chq = (n: number, daysAgo: number): ReceiptRecord | undefined => {
    const x = chequeStudents[n];
    if (!x) return undefined;
    const r = pay(x.s.id, daysAgo, 'Cheque', '', hiral, 1, undefined, { number: String(204100 + n * 17), bank: ['State Bank of India', 'HDFC Bank', 'Bank of Baroda', 'ICICI Bank'][n] ?? 'State Bank of India' });
    return r?.receipts[0];
  };
  const received = chq(0, 0);
  const deposited = chq(1, 3);
  const cleared = chq(2, 8);
  const bounced = chq(3, 9);
  const cheque = (r: ReceiptRecord | undefined) => (r?.chequeId ? db.cheques.find((c) => c.id === r.chequeId) : undefined);
  const cd = cheque(deposited);
  if (cd) {
    cd.status = 'Deposited';
    cd.depositedOn = dayOf(now - 2 * DAY);
  }
  const cc = cheque(cleared);
  if (cc) {
    cc.status = 'Cleared';
    cc.depositedOn = dayOf(now - 7 * DAY);
    cc.clearedOn = dayOf(now - 5 * DAY);
  }
  const cb = cheque(bounced);
  if (cb) {
    cb.depositedOn = dayOf(now - 8 * DAY);
    bounceCheque(db, cb.id, { date: dayOf(now - 4 * DAY), reason: 'Insufficient funds', note: '', charge: true }, now - 4 * DAY, rakesh);
  }
  void received;

  /* ---------- a receipt waiting for the Principal, and one already cancelled ---------- */

  const waiting = spread.map((x) => db.receipts.find((r) => r.studentId === x.s.id && r.mode === 'UPI' && r.status === 'Valid')).find((r) => !!r);
  if (waiting) {
    const st = db.students.find((s) => s.id === waiting.studentId);
    const req = raiseRequest(db, { orgId: school.orgId, action: 'receipt_cancel', schoolId: school.id, recordKind: 'receipt', recordId: waiting.id, amount: waiting.total, title: `Cancel receipt ${waiting.no} · ${studentName(st)}`, detail: 'Collected against the wrong child: the parent paid for the sister.', maker: hiral }, now - DAY, dayOf(now));
    waiting.status = 'Cancel requested';
    waiting.cancel = { requestId: req.id, requestedBy: hiral.name, requestedById: hiral.id, reason: 'Collected against the wrong child: the parent paid for the sister.', at: now - DAY };
  }
  const small = enrolled.filter((_, n) => n % 12 === 9)[0];
  if (small) {
    const r = pay(small.s.id, 2, 'Cash', '', hiral, 1, 1)?.receipts[0];
    if (r && r.total < toPaise(10000)) {
      const st = db.students.find((s) => s.id === r.studentId);
      const req = raiseRequest(db, { orgId: school.orgId, action: 'receipt_cancel', schoolId: school.id, recordKind: 'receipt', recordId: r.id, amount: r.total, title: `Cancel receipt ${r.no} · ${studentName(st)}`, detail: 'Amount typed twice at the counter.', maker: hiral }, now - 2 * DAY, dayOf(now));
      r.status = 'Cancel requested';
      r.cancel = { requestId: req.id, requestedBy: hiral.name, requestedById: hiral.id, reason: 'Amount typed twice at the counter.', at: now - 2 * DAY };
      try {
        decide(db, req, kiran, 'Approved', { note: 'Checked with the cashier.' }, now - 2 * DAY + 3_600_000, dayOf(now));
      } catch {
        /* the request stays waiting */
      }
    }
  }

  /* ---------- refunds of a caution deposit ---------- */

  const joiners = enrolled.filter((x) => joinedInYear(x.s.joinedOn, cur.start, cur.end)).slice(0, 2);
  joiners.forEach((x, n) => {
    const r = pay(x.s.id, 6 + n, 'UPI', 'rahul@okaxis', hiral, 1)?.receipts.find((rc) => rc.lines.some((l) => db.feeHeads.find((h) => h.id === l.headId)?.refundable));
    const line = r?.lines.find((l) => db.feeHeads.find((h) => h.id === l.headId)?.refundable);
    if (!r || !line) return;
    const st = db.students.find((s) => s.id === r.studentId);
    const req = raiseRequest(db, { orgId: school.orgId, action: 'refund', schoolId: school.id, recordKind: 'refund', recordId: `seed-refund-${n}`, amount: line.amount, title: `Refund Rs ${line.amount / 100} · ${studentName(st)}`, detail: 'The child is moving to another city; the caution deposit is returned.', maker: rakesh }, now - (3 - n) * DAY, dayOf(now));
    const fid = `rfd_seed_${n}`;
    req.recordId = fid;
    if (n === 1) {
      req.status = 'Approved';
      req.appliedAt = now - DAY;
      req.history.push({ id: id('rh'), kind: 'Approved', actorId: 'per_harish', actorName: 'Harish Patel', at: now - DAY, otpUsed: true });
    }
    db.refunds.push({ id: fid, orgId: school.orgId, schoolId: school.id, studentId: r.studentId, yearId: cur.id, source: 'line', receiptId: r.id, itemId: line.itemId, amount: line.amount, reason: 'The child is moving to another city; the caution deposit is returned.', mode: n === 1 ? 'Bank transfer' : 'Cash', ...(n === 1 ? { holder: 'Rahul Kapoor', accountNo: '50100123456789', ifsc: 'HDFC0001234' } : {}), requestId: req.id, status: n === 1 ? 'Approved' : 'Requested', createdBy: rakesh.name, createdAt: now - (3 - n) * DAY });
  });

  /* ---------- an ad-hoc charge waiting for the Principal ---------- */

  const uniform = db.feeHeads.find((h) => h.orgId === school.orgId && h.type === 'Ad-hoc' && h.active);
  const chargeFor = enrolled.filter((_, n) => n % 12 === 3)[0];
  if (uniform && chargeFor) {
    ensureBilled(db, chargeFor.s.id, cur.id, now);
    raiseRequest(
      db,
      {
        orgId: school.orgId,
        action: 'adhoc_charge',
        schoolId: school.id,
        recordKind: 'charge',
        recordId: `${chargeFor.s.id}:${uniform.id}`,
        amount: toPaise(1450),
        title: `Charge ${uniform.name} Rs 1,450 · ${studentName(chargeFor.s)}`,
        detail: 'Second set of the house uniform, ordered by the parent.',
        maker: rakesh,
        payload: { studentId: chargeFor.s.id, yearId: cur.id, headId: uniform.id, amount: toPaise(1450), reason: 'Second set of the house uniform, ordered by the parent.', due: dayOf(now + 7 * DAY) },
      },
      now - DAY,
      dayOf(now),
    );
  }

  /* ---------- closed days: all but the two newest ---------- */

  const days = [...new Set(db.receipts.filter((r) => r.schoolId === school.id).map((r) => dayOf(r.at)))].sort();
  const open = new Set([dayOf(now), dayOf(now - DAY)]);
  let shortDone = false;
  for (const date of days.filter((d) => !open.has(d))) {
    const cash = db.receipts.filter((r) => r.schoolId === school.id && r.mode === 'Cash' && receiptCounts(r.status) && dayOf(r.at) === date).reduce((s, r) => s + r.total - r.creditUsed, 0);
    const totals: Record<string, number> = {};
    for (const r of db.receipts.filter((x) => x.schoolId === school.id && receiptCounts(x.status) && dayOf(x.at) === date)) totals[r.mode] = (totals[r.mode] ?? 0) + r.total - r.creditUsed;
    const short = !shortDone && cash > toPaise(500);
    if (short) shortDone = true;
    const counted = short ? cash - toPaise(200) : cash;
    db.dayCloses.push({ id: id('day'), orgId: school.orgId, schoolId: school.id, date, status: 'Closed', totals, counted, difference: counted - cash, remark: short ? 'Two Rs 100 notes were missing; counted twice.' : '', closedBy: hiral.name, closedAt: Date.parse(`${date}T12:30:00Z`) });
  }
  void balanceOf;

  /* ---------- Flow 12b: a few reminders and notices already in the log (the late fine stays off, as every school starts) ---------- */

  const late = overdueOf(db, school.id, cur, dayOf(now)).sort((a, b) => b.overdue - a.overdue).slice(0, 8);
  const entry = (n: number, over: Partial<(typeof db.reminderLog)[number]>) => {
    const f = late[n];
    if (!f) return;
    db.reminderLog.push({ id: id('rlg'), orgId: school.orgId, schoolId: school.id, studentId: f.student.id, at: now - DAY, kind: 'Sent by hand', channel: 'WhatsApp', result: 'Sent', amount: f.overdue, keys: [], by: hiral.name, ...over });
  };
  entry(0, { at: now - 6 * DAY, kind: 'Scheduled', step: 7, by: 'System', keys: late[0] ? [`${late[0].student.id}|${late[0].oldestDue}|7`] : [] });
  entry(1, { at: now - 6 * DAY, kind: 'Scheduled', step: 7, by: 'System', keys: late[1] ? [`${late[1].student.id}|${late[1].oldestDue}|7`] : [] });
  entry(2, { at: now - 6 * DAY, kind: 'Scheduled', step: 7, result: 'Skipped', reason: 'Already reminded today.', by: 'System' });
  entry(0, { at: now - 2 * DAY, kind: 'Demand notice', channel: 'Printed', by: rakesh.name });
  entry(3, { at: now - DAY, by: hiral.name });
  entry(4, { at: now - DAY, by: rakesh.name });
  db.reminderLog.sort((a, b) => b.at - a.at);
}
