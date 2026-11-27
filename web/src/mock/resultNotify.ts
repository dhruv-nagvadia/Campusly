import { RESULTS_TEXTS } from '@/domain/results';
import { id } from '@/lib/ids';
import { deliverToGuardians, holdUntilFor, openWallet, type GuardianTarget, type Wallet } from './communicationDelivery';
import { seedState, type ExamRecord, type MockDb, type ResultNoticeRecord, type ResultPublicationRecord, type SchoolRecord, type StudentRecord } from './db';
import { classLabelById } from './marksCore';
import { logEvent } from './services';
import { receivingGuardians, seeingGuardians } from './resultCore';

/**
 * The messages of Flow 15c-1 to the families (RS6, RS13, RS15, RS17, RS18). The app step is the Exams tab itself (it shows at once); WhatsApp, with SMS where
 * WhatsApp is not available, goes through the shared delivery engine, one call per child, and waits for the end of quiet hours (the first read after it
 * releases the copies). A text never holds a mark, a grade, a percent or a rank (RS27): it takes the child's first name, the exam and the subject only.
 * Delivery counts live on the publication (RSD11); no per-guardian rows are written.
 */

const SAMPLE_PER_RUN = 5;
const FREE: Wallet = { take: () => true, used: 0, close: () => undefined };

export interface NoticeOptions {
  /** Only this guardian (a re-check answer goes to the guardian who asked). */
  guardianId?: string;
  subjectName?: string;
  sample?: { left: number };
}

const textOf = (school: SchoolRecord, e: ExamRecord, classLabel: string, n: ResultNoticeRecord, st: StudentRecord): { text: string; sms: string } => {
  const child = st.firstName;
  let text: string;
  switch (n.kind) {
    case 'published':
      return { text: RESULTS_TEXTS.notifyPublished(e.name, child), sms: RESULTS_TEXTS.notifyPublishedSms(school.name, e.name, child) };
    case 'republished':
      text = RESULTS_TEXTS.notifyRepublished(e.name, child);
      break;
    case 'reminder':
      text = RESULTS_TEXTS.notifyReminder(child, e.name);
      break;
    case 'updated':
      text = RESULTS_TEXTS.notifyUpdated(child, e.name);
      break;
    case 'withdrawn':
      text = RESULTS_TEXTS.notifyWithdrawn(e.name, classLabel);
      break;
    default:
      text = RESULTS_TEXTS.recheckAnsweredWhatsApp(n.subjectName ?? '');
  }
  return { text, sms: `${school.name}: ${text}` };
};

function targets(db: MockDb, st: StudentRecord, n: ResultNoticeRecord): GuardianTarget[] {
  return receivingGuardians(db, st)
    .filter((g) => !n.guardianId || g.id === n.guardianId)
    .map((g) => ({ guardianId: g.id, familyId: g.familyId, name: g.name, relation: g.relation, mobile: g.mobile, email: g.email ?? '' }));
}

/** Sends the WhatsApp and SMS copies of a notice for every student of it; returns the counts. */
function deliver(db: MockDb, school: SchoolRecord, n: ResultNoticeRecord, e: ExamRecord, now: number, sample: { left: number }): { whatsapp: number; sms: number; failed: number; guardians: number } {
  const pub = db.resultPublications.find((p) => p.id === n.publicationId);
  const classLabel = pub ? classLabelById(db, pub.classId) : '';
  const wallet = seedState.building ? FREE : openWallet(db, school.id);
  const out = { whatsapp: 0, sms: 0, failed: 0, guardians: 0 };
  for (const sid of n.studentIds) {
    const st = db.students.find((s) => s.id === sid);
    if (!st) continue;
    const to = targets(db, st, n);
    if (to.length === 0) continue;
    const { text, sms } = textOf(school, e, classLabel, n, st);
    const r = deliverToGuardians({ db, school, wallet, sample, ownerId: n.id, title: e.name, body: '', step: 'first', mode: 'whatsapp', smsFallback: true, to, now, text, smsText: sms, record: false });
    out.whatsapp += r.whatsapp;
    out.sms += r.sms;
    out.failed += r.failed;
    out.guardians += to.length;
  }
  wallet.close(`Results: ${e.name}`, now);
  n.released = true;
  return out;
}

export interface NoticeSent {
  notice: ResultNoticeRecord;
  /** Guardians who see it in the app (the Exams tab). */
  app: number;
  whatsapp: number;
  sms: number;
  /** Guardians whose WhatsApp or SMS copy waits for the end of quiet hours. */
  held: number;
  failed: number;
}

/** Writes the notice and sends it now, or holds the WhatsApp and SMS copies for quiet hours (P9). */
export function notifyStudents(
  db: MockDb,
  school: SchoolRecord,
  e: ExamRecord,
  pub: ResultPublicationRecord,
  kind: ResultNoticeRecord['kind'],
  students: readonly StudentRecord[],
  now: number,
  o: NoticeOptions = {},
): NoticeSent {
  const n: ResultNoticeRecord = {
    id: id('rnt'),
    schoolId: school.id,
    publicationId: pub.id,
    version: pub.version,
    kind,
    studentIds: students.map((s) => s.id),
    ...(o.subjectName ? { subjectName: o.subjectName } : {}),
    ...(o.guardianId ? { guardianId: o.guardianId } : {}),
    at: now,
    released: false,
  };
  db.resultNotices.push(n);
  const app = students.reduce((sum, st) => sum + seeingGuardians(db, st).filter((g) => !o.guardianId || g.id === o.guardianId).length, 0);
  const receivers = students.reduce((sum, st) => sum + targets(db, st, n).length, 0);
  const held = holdUntilFor(db, school.id, now, false);
  if (held !== null) {
    n.heldUntil = held;
    return { notice: n, app, whatsapp: 0, sms: 0, held: receivers, failed: 0 };
  }
  const r = deliver(db, school, n, e, now, o.sample ?? { left: SAMPLE_PER_RUN });
  return { notice: n, app, whatsapp: r.whatsapp, sms: r.sms, held: 0, failed: r.failed };
}

/** Releases the held copies that are due; returns how many notices went out. The delivery counts of the publication move from held to sent. */
export function releaseResultNotices(db: MockDb, school: SchoolRecord, now: number): number {
  const sample = { left: SAMPLE_PER_RUN };
  let steps = 0;
  for (const n of db.resultNotices) {
    if (n.schoolId !== school.id || n.released || n.heldUntil === undefined || n.heldUntil > now) continue;
    const pub = db.resultPublications.find((p) => p.id === n.publicationId);
    const e = pub ? db.exams.find((v) => v.id === pub.examId) : undefined;
    if (!pub || !e) {
      n.released = true;
      continue;
    }
    const before = n.studentIds.reduce((sum, sid) => {
      const st = db.students.find((s) => s.id === sid);
      return sum + (st ? targets(db, st, n).length : 0);
    }, 0);
    const r = deliver(db, school, n, e, now, sample);
    if (n.kind === 'published' || n.kind === 'republished') {
      pub.delivery.held = Math.max(0, pub.delivery.held - before);
      pub.delivery.whatsapp += r.whatsapp;
      pub.delivery.sms += r.sms;
      pub.delivery.failed += r.failed;
    }
    logEvent('result_notice_released', `${n.kind} notice of ${e.name}, ${r.whatsapp} WhatsApp, ${r.sms} SMS`);
    steps += 1;
  }
  return steps;
}
