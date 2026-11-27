import type { AudienceType, CircularChannel } from '@/api/dto/communication';
import { istDayStart } from '@/domain/communication';
import { classIndex, type ClassKey } from '@/domain/school';
import { decide } from './approvalService';
import { circularAccess } from './circularAccess';
import { dayOf, readFamilySet, recordRead, releaseDue, remindCircular, sendCircular, withdrawCircular, type CirX } from './circularService';
import { creditsRecOf } from './communicationDelivery';
import { seedFormsDemo } from './formSeed';
import type { AcademicYearRecord, CircularRecord, MockDb, SchoolRecord } from './db';

/**
 * Demo of Flow 14a-1 on Demo School Bopal: circulars in every state, made by the real service so the numbers follow the rules.
 * Principal Kiran Desai sends to all parents (one is an Emergency, one is withdrawn and corrected) and a staff notice; the Administrative
 * Officer sends a circular that still has unread families and has already sent one reminder; Coordinator Anjali Mehta sends to Class 7; Isha
 * Menon (class teacher of 11-A) has one circular sent after approval, one waiting and one returned; one circular went out minutes ago, so its
 * WhatsApp step is still waiting. Read figures are spread by a repeatable hash, never by chance. The message credits end at 1,164.
 */

const DEMO_SCHOOL = 'sch_bop';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FINAL_CREDITS = 1164;
/** Share of the readers who open it in the first half hour, before the WhatsApp wait ends. */
const EARLY = 0.8;

const hash = (text: string): number => {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 100;
};

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
}

const xFor = (c: Ctx, personId: string, role: string, at: number): CirX | null => {
  const person = c.db.people.find((p) => p.id === personId);
  const assignment = c.db.assignments.find((a) => a.personId === personId && a.roleKey === role && a.schoolId === c.school.id);
  if (!person || !assignment) return null;
  const today = dayOf(at);
  return { db: c.db, school: c.school, person, acc: circularAccess({ kind: 'school', assignment, person, db: c.db, today }, c.school), now: at, today };
};

/** Ten in the morning, IST, `daysAgo` days before today (never in the future). */
const morning = (now: number, daysAgo: number, hour = 10): number => Math.min(now - 5 * 60_000, istDayStart(now - daysAgo * DAY) + hour * HOUR);

/** Reads by a repeatable hash: first the ones before the wait ends (App), then, after the release, the later ones (App or WhatsApp). */
function readsBefore(c: Ctx, circ: CircularRecord, percent: number): void {
  const early = Math.floor(percent * EARLY);
  const staff = circ.audience.type === 'staff';
  const ids = staff ? circ.staffIds : circ.familyIds;
  for (const id of ids) {
    const v = hash(`${circ.id}|${id}`);
    if (v >= early) continue;
    const at = (circ.sentAt ?? c.now) + (1 + (v % 25)) * 60_000;
    if (at > c.now) continue;
    recordRead(c.db, circ, staff ? { staffId: id, channel: 'app', at } : { familyId: id, channel: 'app', at });
  }
}

function readsAfter(c: Ctx, circ: CircularRecord, percent: number, releasedAt: number): void {
  const early = Math.floor(percent * EARLY);
  const done = readFamilySet(c.db, circ.id);
  for (const id of circ.familyIds) {
    const v = hash(`${circ.id}|${id}`);
    if (v < early || v >= percent || done.has(id)) continue;
    const at = releasedAt + (5 + ((v * 7) % 180)) * 60_000;
    if (at > c.now) continue;
    const paid = c.db.circularDeliveries.find((d) => d.circularId === circ.id && d.familyId === id && d.status === 'delivered' && (d.channel === 'whatsapp' || d.channel === 'sms'));
    recordRead(c.db, circ, { familyId: id, channel: paid ? paid.channel : 'app', at });
  }
}

interface Spec {
  by: [string, string];
  daysAgo: number;
  hour?: number;
  title: string;
  body: string;
  type: AudienceType;
  ids: (c: Ctx) => string[];
  channels: CircularChannel[];
  percent: number;
  emergency?: boolean;
  urgent?: boolean;
  correctsId?: string;
}

function send(c: Ctx, s: Spec): CircularRecord | undefined {
  const at = morning(c.now, s.daysAgo, s.hour);
  const x = xFor(c, s.by[0], s.by[1], at);
  if (!x) return undefined;
  try {
    const r = sendCircular(x, {
      kind: 'circular',
      title: s.title,
      body: s.body,
      audience: { type: s.type, ids: s.ids(c) },
      channels: s.channels,
      emergency: !!s.emergency,
      urgent: !!s.urgent,
      attachments: [],
      ...(s.correctsId ? { correctsId: s.correctsId } : {}),
      clientRequestId: `seed-${s.title}`,
    });
    const circ = c.db.circulars.find((v) => v.id === r.id);
    if (!circ || circ.status !== 'sent') return circ;
    readsBefore(c, circ, s.percent);
    releaseDue(c.db, c.school, Math.min(c.now, at + 45 * 60_000));
    readsAfter(c, circ, s.percent, at + 45 * 60_000);
    return circ;
  } catch {
    // a demo circular that no longer fits the data is skipped
    return undefined;
  }
}

const classOf = (c: Ctx, key: string): string[] => c.db.classes.filter((v) => v.schoolId === c.school.id && v.yearId === c.year.id && v.key === key).map((v) => v.id);
const classesBetween = (c: Ctx, from: ClassKey, to: ClassKey): string[] =>
  c.db.classes.filter((v) => v.schoolId === c.school.id && v.yearId === c.year.id && classIndex(v.key) >= classIndex(from) && classIndex(v.key) <= classIndex(to)).map((v) => v.id);
export function seedCircularDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  const c: Ctx = { db, school, year, now };
  const principal: [string, string] = ['per_kiran', 'principal'];

  send(c, { by: principal, daysAgo: 9, title: 'Annual Day rehearsal schedule', body: 'Rehearsals for the Annual Day start on Monday after school. Students of Classes 3 to 8 who are in a performance stay until 4:30 pm. Please send a water bottle and a light snack.', type: 'school', ids: () => [], channels: ['app', 'email'], percent: 86 });
  send(c, { by: principal, daysAgo: 6, hour: 7, title: 'Primary school closed tomorrow: heavy rain', body: 'Because of the red alert for heavy rain, Classes 1 to 5 will stay closed tomorrow. Online worksheets will be shared in the app. Please stay safe.', type: 'class', ids: (k) => classesBetween(k, '1', '5'), channels: ['app', 'whatsapp', 'sms'], percent: 74, emergency: true });
  const picnic = send(c, { by: principal, daysAgo: 4, title: 'Class 4 picnic on 25th', body: 'The Class 4 picnic to the science park is on the 25th. Fee Rs 450. Last date to pay is the 20th.', type: 'class', ids: (k) => classOf(k, '4'), channels: ['app', 'whatsapp'], percent: 60 });
  if (picnic) {
    const x = xFor(c, principal[0], principal[1], morning(now, 4, 15));
    if (x) {
      try {
        withdrawCircular(x, picnic, 'The date was wrong. A corrected circular follows.');
      } catch {
        // the circular stays as sent
      }
      send(c, { by: principal, daysAgo: 4, hour: 15, title: 'Class 4 picnic on 26th (correction)', body: 'The Class 4 picnic to the science park is on the 26th, not the 25th. Fee Rs 450. Last date to pay is the 21st.', type: 'class', ids: (k) => classOf(k, '4'), channels: ['app', 'whatsapp'], percent: 52, correctsId: picnic.id });
    }
  }
  send(c, { by: ['per_anjali', 'coordinator'], daysAgo: 5, title: 'Science exhibition for Class 7', body: 'The Class 7 science exhibition is on Friday. Each student brings a working model and a one-page note. Parents are welcome from 11 am.', type: 'class', ids: (k) => classOf(k, '7'), channels: ['app', 'whatsapp', 'email'], percent: 71 });
  const uniform = send(c, { by: ['per_rohan', 'administrative_officer'], daysAgo: 3, title: 'New uniform from Monday', body: 'From Monday, students of Classes 6 to 8 wear the summer uniform. The school shop is open from 9 am to 1 pm on weekdays.', type: 'class', ids: (k) => classesBetween(k, '6', '8'), channels: ['app', 'whatsapp'], percent: 70 });
  if (uniform) {
    const x = xFor(c, 'per_rohan', 'administrative_officer', Math.min(now, (uniform.sentAt ?? now) + 26 * HOUR));
    if (x) {
      try {
        remindCircular(x, uniform);
      } catch {
        // no reminder in this demo
      }
    }
  }
  send(c, { by: principal, daysAgo: 2, title: 'Staff meeting on Friday', body: 'All staff meet in the library on Friday at 3:15 pm. Agenda: Annual Day duties and the unit test plan.', type: 'staff', ids: () => [], channels: ['app'], percent: 30 });

  // Isha Menon, class teacher of 11-A: one approved, one waiting, one returned
  const homeroom = (): string[] => {
    const x = xFor(c, 'per_isha', 'teacher', now);
    return x ? [...x.acc.ownDivisions.keys()].slice(0, 1) : [];
  };
  teacherPending(c, homeroom, 7, 'Extra class on Saturday', 'There is an extra Chemistry class on Saturday from 9 to 11 am for 11-A.', 'approve');
  teacherPending(c, homeroom, 1, 'Lab visit on Thursday', 'The 11-A students visit the Gujarat Science Centre on Thursday. Bus leaves at 8 am. Carry lunch.', 'await');
  teacherPending(c, homeroom, 3, 'Class trip form', 'Please fill the class trip form for 11-A and return it with Rs 800.', 'return');
  send(c, { by: principal, daysAgo: 0, hour: Math.max(0, Math.min(23, Number(new Date(now + 5.5 * HOUR).toISOString().slice(11, 13)))), title: 'Parent meeting this Saturday', body: 'The parent meeting for Class 10 is on Saturday from 10 am to 1 pm. Please collect the slot slip from the class teacher.', type: 'class', ids: (k) => classOf(k, '10'), channels: ['app', 'whatsapp'], percent: 12 });

  // the demo parent Nirav Sharma has two unread circulars: the two newest that reach his family are left unread
  const nirav = db.people.find((p) => p.id === 'per_nirav');
  const mine = new Set(db.guardians.filter((g) => g.mobile === nirav?.mobile).map((g) => g.familyId));
  const reach = db.circulars.filter((v) => v.schoolId === school.id && v.status === 'sent' && v.audience.type !== 'staff' && v.familyIds.some((f) => mine.has(f))).sort((x, y) => (y.sentAt ?? 0) - (x.sentAt ?? 0)).slice(0, 2);
  const keep = new Set(reach.map((v) => v.id));
  db.circularReads = db.circularReads.filter((r) => !(keep.has(r.circularId) && r.familyId && mine.has(r.familyId)));

  // polls and consent forms (14a-2), after the demo parent's unread circulars were chosen
  seedFormsDemo(db, now);

  // credits end at a round demo figure whatever the circulars cost
  const rec = creditsRecOf(db, school.id);
  const gap = FINAL_CREDITS - rec.balance;
  if (gap !== 0) {
    rec.ledger.splice(1, 0, gap < 0 ? { kind: 'used', count: gap, at: Date.parse(`${year.start}T00:00:00Z`) + 30 * DAY, note: 'Circulars before this term' } : { kind: 'topup', count: gap, at: Date.parse(`${year.start}T00:00:00Z`) + 30 * DAY, note: 'Top-up' });
    rec.balance = FINAL_CREDITS;
  }
}

/** A teacher circular that is waiting (`await`) or was returned by the Principal (`return`). */
function teacherPending(c: Ctx, ids: () => string[], daysAgo: number, title: string, body: string, how: 'await' | 'return' | 'approve'): void {
  const at = morning(c.now, daysAgo, 14);
  const x = xFor(c, 'per_isha', 'teacher', at);
  if (!x) return;
  try {
    const r = sendCircular(x, { kind: 'circular', title, body, audience: { type: 'division', ids: ids() }, channels: ['app', 'whatsapp'], attachments: [], clientRequestId: `seed-${title}` });
    if (how === 'await') return;
    const circ = c.db.circulars.find((v) => v.id === r.id);
    const req = circ?.requestId ? c.db.approvalRequests.find((v) => v.id === circ.requestId) : undefined;
    const kiran = c.db.people.find((p) => p.id === 'per_kiran');
    if (!circ || !req || !kiran) return;
    const when = at + 3 * HOUR;
    if (how === 'return') {
      decide(c.db, req, kiran, 'Rejected', { note: 'Please add the last date to return the form.' }, when, dayOf(when));
      return;
    }
    decide(c.db, req, kiran, 'Approved', {}, when, dayOf(when));
    readsBefore(c, circ, 64);
    releaseDue(c.db, c.school, Math.min(c.now, when + 45 * 60_000));
    readsAfter(c, circ, 64, when + 45 * 60_000);
  } catch {
    // skipped
  }
}
