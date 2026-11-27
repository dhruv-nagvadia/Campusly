import type { AudienceType } from '@/api/dto/communication';
import { CREDITS_WARN_AT, DEFAULT_RULES, PLAN_CREDITS, quietEndAfter, reminderOutcome, smsOutcome, TEXTS, whatsappOutcome, linkOf } from '@/domain/communication';
import type { CircularDeliveryRecord, CommunicationRulesRecord, MessageCreditsRecord, MockDb, SchoolRecord } from './db';
import { sendMessage } from './services';

/**
 * The shared delivery engine of Flow 14 (decision D12). Flow 14a circulars use it now; 14b (diary and homework) and 14c (syllabus) reuse it:
 * - `rulesRecordOf` / `creditsRecOf`: the communication rules and the message credit counter of a school;
 * - `resolveAudience`: a class, division, the whole school or the staff -> families -> guardians (de-duplicated by mobile) or staff ids;
 * - `deliverToGuardians`: one release of one step to a list of guardians (WhatsApp with SMS fallback, SMS alone, email, or a reminder),
 *   one credit per WhatsApp or SMS attempt, a row per attempt in `circularDeliveries`, at most five sample messages to the outbox;
 * - the time rules (steps, quiet hours) are pure functions in `src/domain/communication.ts`.
 * `ownerId` is the id of whatever is being delivered (a circular today); the tables are keyed by it, so a later flow can use its own ids.
 * The mock has no clock: the callers release due steps when something is read or when "Run due steps now" is pressed (R30).
 */

/* ---------- rules and credits of a school ---------- */

export function rulesRecordOf(db: MockDb, schoolId: string): CommunicationRulesRecord {
  let rec = db.communicationRules.find((r) => r.schoolId === schoolId);
  if (!rec) {
    rec = { schoolId, rules: { ...DEFAULT_RULES, wholeSchoolRoles: [...DEFAULT_RULES.wholeSchoolRoles], emergencyRoles: [...DEFAULT_RULES.emergencyRoles] }, saved: false, updatedBy: null, updatedAt: null };
    db.communicationRules.push(rec);
  }
  return rec;
}

export const rulesOf = (db: MockDb, schoolId: string) => rulesRecordOf(db, schoolId).rules;

/**
 * The moment a WhatsApp or SMS copy must wait for, when `now` falls inside the school's quiet hours; null when it can go now. An **urgent** message
 * (Flow 15a-2, R22: a date sheet change less than 24 hours before a paper) ignores quiet hours and is always null.
 */
export function holdUntilFor(db: MockDb, schoolId: string, now: number, urgent = false): number | null {
  if (urgent) return null;
  const rules = rulesOf(db, schoolId);
  return quietEndAfter(now, rules.quietFrom, rules.quietTo);
}

export function creditsRecOf(db: MockDb, schoolId: string): MessageCreditsRecord {
  let rec = db.messageCredits.find((r) => r.schoolId === schoolId);
  if (!rec) {
    const year = db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');
    const start = year?.start ?? new Date().toISOString().slice(0, 10);
    rec = {
      schoolId,
      balance: PLAN_CREDITS,
      granted: PLAN_CREDITS,
      periodStart: start,
      periodEnd: year?.end ?? start,
      warnAt: CREDITS_WARN_AT,
      ledger: [{ kind: 'grant', count: PLAN_CREDITS, at: Date.parse(`${start}T00:00:00Z`), note: 'Plan credits' }],
    };
    db.messageCredits.push(rec);
  }
  return rec;
}

/** Takes credits one by one during a release and writes one ledger row when it is closed. */
export interface Wallet {
  /** True and one credit less when a credit is left. */
  take(): boolean;
  readonly used: number;
  close(note: string, now: number): void;
}

export function openWallet(db: MockDb, schoolId: string): Wallet {
  const rec = creditsRecOf(db, schoolId);
  let used = 0;
  return {
    take: () => {
      if (rec.balance <= 0) return false;
      rec.balance -= 1;
      used += 1;
      return true;
    },
    get used() {
      return used;
    },
    close: (note, now) => {
      if (used > 0) rec.ledger.push({ kind: 'used', count: -used, at: now, note });
    },
  };
}

/* ---------- the audience ---------- */

export interface GuardianTarget {
  guardianId: string;
  familyId: string;
  name: string;
  relation: string;
  mobile: string;
  email: string;
}

export interface ResolvedAudience {
  /** Families in the audience, each once (a family with two children counts once). */
  familyIds: string[];
  /** Guardians who receive messages and have a mobile, de-duplicated by mobile. */
  guardians: GuardianTarget[];
  /** Families with no such guardian: counted, but listed under "Could not deliver". */
  unreachable: number;
  /** Staff of a staff audience (Active and On notice). */
  staffIds: string[];
  withEmail: number;
}

/** The guardians who can be messaged: "receives messages" ticked and a mobile, one per mobile. */
export function guardiansOfFamilies(db: MockDb, familyIds: readonly string[]): GuardianTarget[] {
  const wanted = new Set(familyIds);
  const seen = new Set<string>();
  const out: GuardianTarget[] = [];
  for (const g of db.guardians) {
    if (!wanted.has(g.familyId) || !g.receivesMessages || !g.mobile || seen.has(g.mobile)) continue;
    seen.add(g.mobile);
    out.push({ guardianId: g.id, familyId: g.familyId, name: g.name, relation: g.relation, mobile: g.mobile, email: g.email ?? '' });
  }
  return out;
}

/**
 * Works out who an audience is on the day of sending (R4, D3). A student counts with an Active or Detained enrolment in the year; a class
 * is a class id, a division a division id. `ids` are not checked here (the caller checks them against the school).
 */
export function resolveAudience(db: MockDb, school: SchoolRecord, yearId: string, a: { type: AudienceType; ids: readonly string[] }): ResolvedAudience {
  if (a.type === 'staff') {
    const staffIds = db.staff.filter((s) => s.schoolId === school.id && (s.status === 'active' || s.status === 'notice')).map((s) => s.id);
    return { familyIds: [], guardians: [], unreachable: 0, staffIds, withEmail: 0 };
  }
  const ids = new Set(a.ids);
  const students = new Map(db.students.filter((s) => s.schoolId === school.id).map((s) => [s.id, s]));
  const families = new Set<string>();
  for (const e of db.enrolments) {
    if (e.schoolId !== school.id || e.yearId !== yearId || (e.status !== 'active' && e.status !== 'detained')) continue;
    if (a.type === 'class' && !ids.has(e.classId)) continue;
    if (a.type === 'division' && !(e.divisionId && ids.has(e.divisionId))) continue;
    if (a.type !== 'school' && a.type !== 'class' && a.type !== 'division') continue;
    const st = students.get(e.studentId);
    if (st) families.add(st.familyId);
  }
  const familyIds = [...families].sort();
  const guardians = guardiansOfFamilies(db, familyIds);
  const reached = new Set(guardians.map((g) => g.familyId));
  // a family whose only reachable guardian shared a mobile with another family is still reached through that mobile
  const mobiles = new Set(guardians.map((g) => g.mobile));
  const reachedAlso = (fid: string): boolean => db.guardians.some((g) => g.familyId === fid && g.receivesMessages && g.mobile !== '' && mobiles.has(g.mobile));
  const unreachable = familyIds.filter((f) => !reached.has(f) && !reachedAlso(f)).length;
  return { familyIds, guardians, unreachable, staffIds: [], withEmail: guardians.filter((g) => g.email !== '').length };
}

/* ---------- link tokens ---------- */

/** A long token per guardian and circular. Repeatable, so the seed is the same every time; it carries no student name (D7). */
export function tokenOf(ownerId: string, guardianId: string): string {
  let out = '';
  for (let round = 0; round < 3; round++) {
    let h = 2166136261 ^ (round * 7919);
    for (const ch of `${ownerId}|${guardianId}|${round}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

/* ---------- one release of one step ---------- */

export type DeliverMode = 'whatsapp' | 'sms' | 'email' | 'reminder';

export interface DeliverInput {
  db: MockDb;
  school: SchoolRecord;
  wallet: Wallet;
  /** Messages left to write to the outbox in this run (the outbox keeps 30: D2). */
  sample: { left: number };
  ownerId: string;
  title: string;
  body: string;
  step: CircularDeliveryRecord['step'];
  /** `whatsapp`: WhatsApp, and SMS where WhatsApp is not available when `smsFallback`. `sms`: SMS alone. `email`: free. `reminder`: WhatsApp or SMS. */
  mode: DeliverMode;
  smsFallback: boolean;
  to: readonly GuardianTarget[];
  now: number;
  /** A poll or consent form (14a-2): the WhatsApp text instead of the circular text. The link is added after it. */
  formText?: string;
  /** A calendar message (14a-3): the WhatsApp text as it is, with no link (it is not a circular). */
  text?: string;
  /** A calendar message: the SMS text as it is, with no link. */
  smsText?: string;
  /** `false`: keep only the counts, no `circularDeliveries` row per guardian (calendar messages). */
  record?: boolean;
  /**
   * Flow 15a-2: an urgent message. It is sent at once (the caller does not hold it for quiet hours, see `holdUntilFor`) and every guardian who got
   * the WhatsApp copy also gets an SMS copy (one more credit each), because a change this close to a paper must be seen.
   */
  urgent?: boolean;
}

export interface DeliverResult {
  delivered: number;
  failed: number;
  whatsapp: number;
  sms: number;
  email: number;
  /** Guardians not tried because the credits ran out; the next release tries them. */
  short: number;
}

/**
 * Writes one attempt per guardian: delivered, or failed by the demo rule (R17). A delivered WhatsApp or SMS takes one credit; when none is
 * left the guardian is not tried at all (and no row is written), so a later release picks them up. Email costs nothing.
 */
export function deliverToGuardians(i: DeliverInput): DeliverResult {
  const out: DeliverResult = { delivered: 0, failed: 0, whatsapp: 0, sms: 0, email: 0, short: 0 };
  const push = (g: GuardianTarget, channel: CircularDeliveryRecord['channel'], failed: CircularDeliveryRecord['reason'] | null): void => {
    if (i.record !== false) i.db.circularDeliveries.push({
      circularId: i.ownerId,
      familyId: g.familyId,
      guardianId: g.guardianId,
      channel,
      step: i.step,
      status: failed ? 'failed' : 'delivered',
      ...(failed ? { reason: failed } : {}),
      at: i.now,
    });
    if (failed) out.failed += 1;
    else out.delivered += 1;
  };
  const sample = (channel: 'sms' | 'whatsapp' | 'email', to: string, text: string): void => {
    if (i.sample.left <= 0) return;
    i.sample.left -= 1;
    sendMessage(channel, to, text);
  };
  for (const g of i.to) {
    const link = linkOf(tokenOf(i.ownerId, g.guardianId));
    if (i.mode === 'email') {
      if (!g.email) continue;
      const mail = TEXTS.email(i.school.name, i.title, i.body, link);
      push(g, 'email', null);
      out.email += 1;
      sample('email', g.email, `${mail.subject}\n${mail.body}`);
      continue;
    }
    const outcome = i.mode === 'sms' ? smsOutcome(g.mobile) : i.mode === 'reminder' ? reminderOutcome(g.mobile) : whatsappOutcome(g.mobile, i.smsFallback);
    if (outcome === 'none') {
      push(g, i.mode === 'sms' ? 'sms' : 'whatsapp', i.mode === 'sms' || g.mobile.endsWith('9') ? 'no_number' : 'no_whatsapp');
      continue;
    }
    if (!i.wallet.take()) {
      out.short += 1;
      continue;
    }
    push(g, outcome, null);
    if (outcome === 'whatsapp') {
      out.whatsapp += 1;
      sample('whatsapp', g.mobile, i.text ? i.text : i.mode === 'reminder' ? TEXTS.reminderWhatsapp(i.title, link) : i.formText ? `${i.formText} ${link}` : TEXTS.whatsapp(i.school.name, i.title, link));
      if (i.urgent && i.wallet.take()) {
        push(g, 'sms', null);
        out.sms += 1;
        sample('sms', g.mobile, i.smsText ? i.smsText : TEXTS.sms(i.school.name, link));
      }
    } else {
      out.sms += 1;
      sample('sms', g.mobile, i.smsText ? i.smsText : i.mode === 'reminder' ? TEXTS.reminderSms(i.school.name, link) : TEXTS.sms(i.school.name, link));
    }
  }
  return out;
}

/** Guardians who already have an attempt for this step of this owner (so a release never tries them twice). */
export function attemptedIn(db: MockDb, ownerId: string, step: CircularDeliveryRecord['step']): Set<string> {
  const out = new Set<string>();
  for (const d of db.circularDeliveries) if (d.circularId === ownerId && d.step === step) out.add(d.guardianId);
  return out;
}
