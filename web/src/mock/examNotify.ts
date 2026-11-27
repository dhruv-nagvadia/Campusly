import { id } from '@/lib/ids';
import { deliverToGuardians, holdUntilFor, openWallet, resolveAudience, type Wallet } from './communicationDelivery';
import { seedState, type ExamNoticeRecord, type ExamRecord, type MockDb, type SchoolRecord } from './db';
import { classById, studentsSee } from './examSheetCore';
import { logEvent } from './services';

/**
 * The messages of Flow 15a-2 to the families of a class (date sheet sent, change, hall tickets, evening reminder). The app step is the Exams tab
 * itself (it shows at once); WhatsApp, with SMS where WhatsApp is not available, goes through the shared delivery engine and waits for the end of
 * quiet hours, except an urgent change (R22, R35). Hall ticket notices are app only (section 7). The mock has no clock: held copies are released by
 * the first read after their time and by "Run exam jobs now" (D11).
 */

const SAMPLE_PER_RUN = 5;
const FREE: Wallet = { take: () => true, used: 0, close: () => undefined };

export interface NoticeInput {
  kind: ExamNoticeRecord['kind'];
  text: string;
  urgent?: boolean;
  version: number;
  /** No WhatsApp or SMS copy (hall tickets). */
  appOnly?: boolean;
  /** 15a-3: tell these families of the classes only (the reminder with a seat, a changed seat). */
  familyIds?: readonly string[];
}

/** Students of the classes who see their own date sheet in the app (from the class the school chose). */
export function studentsToTell(db: MockDb, school: SchoolRecord, e: ExamRecord, classIds: readonly string[]): number {
  let n = 0;
  for (const cid of classIds) {
    const cls = classById(db, cid);
    if (!cls || !studentsSee(db, school.id, cls.key)) continue;
    n += db.enrolments.filter((en) => en.schoolId === school.id && en.yearId === e.yearId && en.classId === cid && (en.status === 'active' || en.status === 'detained')).length;
  }
  return n;
}

function deliver(db: MockDb, school: SchoolRecord, n: ExamNoticeRecord, e: ExamRecord, now: number, sample: { left: number }): void {
  const aud = resolveAudience(db, school, e.yearId, { type: 'class', ids: n.classIds });
  if (n.familyIds) {
    const only = new Set(n.familyIds);
    aud.guardians = aud.guardians.filter((g) => only.has(g.familyId));
  }
  const wallet = seedState.building ? FREE : openWallet(db, school.id);
  const r = deliverToGuardians({
    db,
    school,
    wallet,
    sample,
    ownerId: n.id,
    title: e.name,
    body: '',
    step: 'first',
    mode: 'whatsapp',
    smsFallback: true,
    to: aud.guardians,
    now,
    text: n.text,
    smsText: n.smsText,
    record: false,
    urgent: n.urgent,
  });
  wallet.close(`Exams: ${e.name}`, now);
  n.whatsApp = r.whatsapp;
  n.sms = r.sms;
  n.short = r.short;
  n.released = true;
}

/** Writes the notice and sends it now, or holds the WhatsApp and SMS copies for quiet hours. */
export function notifyClasses(db: MockDb, school: SchoolRecord, e: ExamRecord, classIds: readonly string[], i: NoticeInput, now: number, sample: { left: number } = { left: SAMPLE_PER_RUN }): ExamNoticeRecord {
  const aud = resolveAudience(db, school, e.yearId, { type: 'class', ids: [...classIds] });
  if (i.familyIds) {
    const only = new Set(i.familyIds);
    aud.familyIds = aud.familyIds.filter((f) => only.has(f));
    aud.guardians = aud.guardians.filter((g) => only.has(g.familyId));
  }
  const urgent = !!i.urgent;
  const n: ExamNoticeRecord = {
    id: id('ent'),
    schoolId: school.id,
    examId: e.id,
    classIds: [...classIds],
    kind: i.kind,
    at: now,
    text: i.text,
    smsText: `${school.name}: ${i.text}`,
    urgent,
    families: aud.familyIds.length,
    guardians: aud.guardians.length,
    students: studentsToTell(db, school, e, classIds),
    whatsApp: 0,
    sms: 0,
    short: 0,
    released: false,
    version: i.version,
    ...(i.familyIds ? { familyIds: [...aud.familyIds] } : {}),
  };
  db.examNotices.push(n);
  if (i.appOnly) {
    n.released = true;
    return n;
  }
  const held = holdUntilFor(db, school.id, now, urgent);
  if (held !== null) n.heldUntil = held;
  else deliver(db, school, n, e, now, sample);
  return n;
}

/** Releases held copies that are due; returns how many notices went out. */
export function releaseExamNotices(db: MockDb, school: SchoolRecord, now: number): number {
  const sample = { left: SAMPLE_PER_RUN };
  let steps = 0;
  for (const n of db.examNotices) {
    if (n.schoolId !== school.id || n.released || n.heldUntil === undefined || n.heldUntil > now) continue;
    const e = db.exams.find((v) => v.id === n.examId);
    if (!e) {
      n.released = true;
      continue;
    }
    deliver(db, school, n, e, now, sample);
    logEvent('exam_notice_released', `${n.kind} notice of ${e.name}, ${n.whatsApp} WhatsApp, ${n.sms} SMS`);
    steps += 1;
  }
  return steps;
}

