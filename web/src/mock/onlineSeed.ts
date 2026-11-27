import { orderLines } from '@/domain/collection';
import type { GatewayOutcome, PayMethod } from '@/domain/onlinePay';
import { openLinesOf } from './collectionService';
import type { MockDb, PersonRecord, StudentRecord } from './db';
import { ensureBilled } from './feeService';
import { createOrder, runOutcome, startOrder, sweepOrders } from './onlineService';

/**
 * Demo data of flow 12c. The parent Nirav Sharma (9825070001) is given a real family of Demo School Bopal with two children and
 * nothing paid, so the parent pages have dues to pay. Other families have online orders in every state: paid (UPI, card, net
 * banking), failed, still waiting, ended, a delayed confirmation, a duplicate confirmation and a confirmed amount that did not match
 * (waiting for the Accountant). Counter seeding closes older days, so online payments sit on the two open days only.
 */

const MIN = 60_000;
const HOUR = 3_600_000;

export function seedOnline(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const cur = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !cur) return;

  const kids = db.enrolments
    .filter((e) => e.schoolId === school.id && e.yearId === cur.id && e.status === 'active')
    .flatMap((e) => db.students.filter((s) => s.id === e.studentId && s.status === 'active'));
  const alone = (k: StudentRecord): boolean => db.students.filter((x) => x.familyId === k.familyId).length === 1;
  const clean = (k: StudentRecord): boolean => {
    if (!alone(k) || db.receipts.some((r) => r.studentId === k.id)) return false;
    ensureBilled(db, k.id, cur.id, now);
    return openLinesOf(db, k.id, cur.id).length >= 2;
  };
  const pair: StudentRecord[] = [];
  for (const k of [...kids].sort((a, b) => a.admissionNo.localeCompare(b.admissionNo))) {
    if (pair.length === 2) break;
    if (clean(k)) pair.push(k);
  }
  const [first, second] = pair;
  if (first && second) {
    // two brothers and sisters of one new family: the second child joins the first child's family
    const father = db.guardians.find((g) => g.familyId === first.familyId && g.primary);
    const family = db.families.find((f) => f.id === first.familyId);
    if (father) {
      father.name = 'Nirav Sharma';
      father.mobile = '9825070001';
      father.relation = 'Father';
    }
    if (family) family.name = 'Sharma family';
    second.familyId = first.familyId;
    second.currentAddress = first.currentAddress;
    first.firstName = 'Aarav';
    for (const k of pair) k.lastName = 'Sharma';
  }
  const sharma = new Set(pair.map((k) => k.id));

  const others = kids
    .filter((k) => !sharma.has(k.id))
    .sort((a, b) => a.admissionNo.localeCompare(b.admissionNo))
    .filter((_, n) => n % 17 === 3);

  const place = (k: StudentRecord | undefined, count: number, ago: number, method: PayMethod, outcome: GatewayOutcome, detail = ''): void => {
    if (!k) return;
    try {
      ensureBilled(db, k.id, cur.id, now);
      const lines = orderLines(openLinesOf(db, k.id, cur.id)).slice(0, count);
      if (lines.length === 0) return;
      const guardian = db.guardians.find((g) => g.familyId === k.familyId && g.primary) ?? db.guardians.find((g) => g.familyId === k.familyId);
      const parent = { id: `guardian_${guardian?.id ?? k.familyId}`, name: guardian?.name ?? 'Parent', mobile: guardian?.mobile ?? '' } as unknown as PersonRecord;
      const at = now - ago;
      const o = createOrder(db, school, parent, [k], lines.map((l) => ({ itemId: l.id, balance: l.balance })), at);
      startOrder(db, school, o, method, at + MIN);
      runOutcome(db, o, outcome, detail, at + 2 * MIN);
    } catch {
      /* a closed day or a line already taken: the demo simply has one order less */
    }
  };

  // yesterday: settled today
  place(others[0], 1, 20 * HOUR, 'UPI', 'paid', 'ra****@okhdfc');
  place(others[1], 2, 21 * HOUR, 'Card', 'paid');
  place(others[2], 1, 22 * HOUR, 'Net banking', 'paid', 'HDFC Bank');
  // today
  place(others[3], 1, 3 * HOUR, 'UPI', 'paid', 'pa****@oksbi');
  place(others[4], 1, 2 * HOUR, 'Card', 'failed');
  place(others[5], 1, 2.5 * HOUR, 'UPI', 'twice', 'me****@okicici');
  place(others[6], 1, HOUR, 'UPI', 'wrong_amount', 'an****@okaxis');
  place(others[7], 1, 40 * MIN, 'Net banking', 'delayed', 'SBI');
  // still open at the gateway page, and one that ran out of time
  place(others[8], 1, 10 * MIN, 'UPI', 'close');
  place(others[9], 1, 5 * HOUR, 'Card', 'close');
  sweepOrders(db, school.id, now);
}
