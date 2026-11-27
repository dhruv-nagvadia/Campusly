import type { NoteSeenState } from '@/api/dto/diaryNotes';
import { inQuietHours, IST_MS, minuteOfDay, quietEndAfter, whatsappOutcome } from '@/domain/communication';
import { APPROVER_WORDS, CATEGORY_LABELS, NOTE_TEXTS, schoolDaysAfter, seenStateOf, type ApproverKind } from '@/domain/diaryNotes';
import { scopeCovers } from '@/domain/school';
import type { ChainStep } from '@/domain/approvals';
import { guardiansOf, tellStaff } from './attendanceNotify';
import { schoolDates, teachersOf } from './attendanceService';
import { currentYearOf } from './circularService';
import { openWallet, rulesOf as communicationRulesOf, type Wallet } from './communicationDelivery';
import { seedState, type AcademicYearRecord, type DivisionRecord, type GuardianRecord, type MockDb, type NoteRecipientRecord, type NoteRecord, type PersonRecord, type SchoolRecord, type StudentRecord } from './db';
import { classKeyOf } from './diaryAccess';
import { nameOfStudent } from './diaryHomeworkService';
import { isPrincipalOfSchool, openRequestOf, approversOf, raiseRequest } from './approvalService';
import { sendMessage } from './services';
import { enrolmentOf } from './studentService';
import { requestNo } from '@/domain/approvals';

/**
 * Flow 14b-II shared pieces of notes to parents: lookups, who approves, the seen state, school days since a note was sent, raising the
 * approvals request, and delivery to the guardians (`openDelivery` / `sendNote`). The writing, editing, deciding and replying are in
 * `diaryNotesService.ts`; the DTOs in `diaryNotesViews.ts` and `diaryNotesReports.ts`. Access is `diaryNotesAccess.ts`.
 */

export const noteOf = (db: MockDb, schoolId: string, id: string | undefined): NoteRecord | undefined => db.notes.find((n) => n.id === id && n.schoolId === schoolId);
export const studentOfNote = (db: MockDb, n: NoteRecord): StudentRecord | undefined => db.students.find((s) => s.id === n.studentId);
export const divisionById = (db: MockDb, id: string): DivisionRecord | undefined => db.divisions.find((d) => d.id === id);
export const personById = (db: MockDb, id: string | undefined): PersonRecord | undefined => db.people.find((p) => p.id === id);
export const guardianById = (db: MockDb, id: string | null | undefined): GuardianRecord | undefined => (id ? db.guardians.find((g) => g.id === id) : undefined);
export const studentNameOf = (db: MockDb, n: NoteRecord): string => {
  const st = studentOfNote(db, n);
  return st ? nameOfStudent(st) : '';
};

/** The division the child is in now, in the year of the note (Q40). */
export function currentDivisionOf(db: MockDb, n: NoteRecord): DivisionRecord | undefined {
  const en = enrolmentOf(db, n.studentId, n.yearId);
  return en?.divisionId ? divisionById(db, en.divisionId) : undefined;
}

export const yearOfNote = (db: MockDb, n: NoteRecord): AcademicYearRecord | undefined => db.academicYears.find((y) => y.id === n.yearId);
/** The reason a note is read only: its year is not the Current one (BR-30-12). */
export const noteLock = (db: MockDb, n: NoteRecord): string | null => (yearOfNote(db, n)?.status === 'current' ? null : 'This year is closed.');

/* ---------- the seen state ---------- */

export function seenOf(n: NoteRecord): NoteSeenState | null {
  return seenStateOf({ status: n.status, sources: n.acks.map((a) => a.source), recipients: n.recipients.length, failed: n.recipients.filter((r) => r.status === 'failed').length });
}

/** The first acknowledgement by a button or a reply: the school's "Seen" (PV5). Phone records are not a guardian's own. */
export const firstAck = (n: NoteRecord) => [...n.acks].filter((a) => a.source !== 'phone').sort((a, b) => a.at - b.at)[0];
export const hasOwnAck = (n: NoteRecord): boolean => n.acks.some((a) => a.source !== 'phone');
export const phoneAck = (n: NoteRecord) => n.acks.find((a) => a.source === 'phone');

/** School days up to today, for "days since sent". Built once per request. */
export class Calendar {
  private days: string[];
  constructor(db: MockDb, year: AcademicYearRecord | undefined, readonly today: string) {
    const upTo = year && today > year.end ? year.end : today;
    this.days = year ? schoolDates(db, year, year.start, upTo) : [];
  }
  since(sentDay: string): number {
    return schoolDaysAfter(sentDay, this.today, this.days);
  }
}

export const istDay = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);

/** School days since sent while nobody has acknowledged (or phoned); null otherwise. */
export function daysSinceSent(n: NoteRecord, cal: Calendar): number | null {
  if (n.status !== 'sent' || n.sentAt === null || n.acks.length > 0) return null;
  return cal.since(istDay(n.sentAt));
}

/* ---------- who approves (NT5, Q4, Q5) ---------- */

export interface ApproverPlan {
  kind: ApproverKind;
  personIds: string[];
  names: string[];
  step: ChainStep;
}

const liveLeader = (l: { since: string; until?: string }, today: string): boolean => l.since <= today && (!l.until || l.until > today);

/**
 * The people who check a note written for this division: the Coordinators and Section Heads whose scope covers its class, else the Vice
 * Principal, else the Principal. The writer is never on the list. A writer who is also the Principal goes to a Trustee (the engine rule).
 */
export function approverPlan(db: MockDb, school: SchoolRecord, d: DivisionRecord, writerPersonId: string, today: string): ApproverPlan {
  const names = (ids: string[]): string[] => ids.map((i) => personById(db, i)?.name ?? '').filter(Boolean);
  if (isPrincipalOfSchool(db, writerPersonId, school.id, today)) return { kind: 'trustee', personIds: [], names: [], step: { kind: 'trustee', personIds: [], state: 'Waiting' } };
  const key = classKeyOf(db, d);
  const unique = (ids: string[]): string[] => [...new Set(ids)];
  const leaders = unique(db.leaders.filter((l) => l.schoolId === school.id && (l.role === 'coordinator' || l.role === 'section_head') && liveLeader(l, today) && l.personId !== writerPersonId && !!key && scopeCovers(l.scope, key)).map((l) => l.personId));
  if (leaders.length > 0) return { kind: 'leader', personIds: leaders, names: names(leaders), step: { kind: 'reporting_head', personIds: leaders, state: 'Waiting' } };
  const vices = unique(db.leaders.filter((l) => l.schoolId === school.id && l.role === 'vice_principal' && liveLeader(l, today) && l.personId !== writerPersonId).map((l) => l.personId));
  if (vices.length > 0) return { kind: 'vice_principal', personIds: vices, names: names(vices), step: { kind: 'reporting_head', personIds: vices, state: 'Waiting' } };
  const principals = unique(db.assignments.filter((a) => a.roleKey === 'principal' && a.schoolId === school.id && a.startsOn <= today && (!a.endsOn || a.endsOn >= today) && a.personId !== writerPersonId).map((a) => a.personId));
  return { kind: 'principal', personIds: [], names: names(principals), step: { kind: 'principal', personIds: [], state: 'Waiting' } };
}

export const approverWords = (p: ApproverPlan): string => APPROVER_WORDS[p.kind];

/** Raises the request of a note and tells the approvers (NT4, PV, section 7). The note is Awaiting. */
export function askApproval(db: MockDb, school: SchoolRecord, n: NoteRecord, plan: ApproverPlan, maker: PersonRecord, now: number, today: string): number {
  const st = studentOfNote(db, n);
  const req = raiseRequest(
    db,
    {
      orgId: school.orgId,
      action: 'student_note',
      schoolId: school.id,
      recordKind: 'student_note',
      recordId: n.id,
      amount: 0,
      title: `${CATEGORY_LABELS[n.category]} note to parents · ${st ? nameOfStudent(st) : ''}`,
      detail: n.text || (n.voice ? `Voice note, ${n.voice.durationSec} seconds` : ''),
      maker,
      steps: [{ ...plan.step, personIds: [...plan.step.personIds] }],
    },
    now,
    today,
  );
  n.requestId = req.id;
  n.status = 'awaiting';
  n.history.push({ at: now, by: maker.name, kind: 'sent_for_approval' });
  for (const p of approversOf(db, req, today)) tellStaff(p, NOTE_TEXTS.approver(CATEGORY_LABELS[n.category]));
  return req.seq;
}

/** The number of the open or last request of a note, REQ-0012, else null. */
export function requestNoOf(db: MockDb, n: NoteRecord): string | null {
  const req = n.requestId ? db.approvalRequests.find((r) => r.id === n.requestId) : undefined;
  return req ? requestNo(req.seq) : null;
}

export const openRequestOfNote = (db: MockDb, n: NoteRecord) => openRequestOf(db, 'student_note', n.id);

/* ---------- delivery (PV1, PV3, PV4) ---------- */

/** What one request writes to the outbox at most (the outbox keeps 30 lines, so a bulk write must not push the OTPs out). */
export const SAMPLE_PER_RUN = 5;

export interface Delivery {
  db: MockDb;
  school: SchoolRecord;
  wallet: Wallet;
  sample: { left: number };
  now: number;
  quietFrom: string;
  quietTo: string;
}

/** The demo seed does not use message credits, so the fresh database keeps its full balance. */
const FREE: Wallet = { take: () => true, used: 0, close: () => undefined };

export function openDelivery(db: MockDb, school: SchoolRecord, now: number): Delivery {
  const rules = communicationRulesOf(db, school.id);
  return { db, school, wallet: seedState.building ? FREE : openWallet(db, school.id), sample: { left: SAMPLE_PER_RUN }, now, quietFrom: rules.quietFrom, quietTo: rules.quietTo };
}

export const closeDelivery = (d: Delivery, label: string): void => d.wallet.close(label, d.now);

/** The moment a WhatsApp or SMS is held until, when it falls in the branch quiet hours; null otherwise (the app step is never held). */
export const heldUntil = (d: Pick<Delivery, 'now' | 'quietFrom' | 'quietTo'>): number | null => quietEndAfter(d.now, d.quietFrom, d.quietTo);
export const inQuiet = (db: MockDb, schoolId: string, now: number): boolean => {
  const r = communicationRulesOf(db, schoolId);
  return inQuietHours(minuteOfDay(now), r.quietFrom, r.quietTo);
};

/**
 * The recipients of a note: the guardians of the child's family less every guardian with "Do not send notes" (BR-30-07), one per mobile.
 * In the app every recipient can read it; WhatsApp and SMS go only to guardians with "Receives messages" (Q41): WhatsApp, SMS where the demo
 * number has no WhatsApp, failed where it has neither. A guardian with no mobile is a failed recipient. The text of the note is never sent.
 */
export function buildRecipients(d: Delivery, st: StudentRecord): NoteRecipientRecord[] {
  const out: NoteRecipientRecord[] = [];
  const seen = new Set<string>();
  const first = st.firstName;
  for (const g of guardiansOf(d.db, st)) {
    if (g.notesBlocked) continue;
    if (g.mobile) {
      if (seen.has(g.mobile)) continue;
      seen.add(g.mobile);
    }
    if (!g.mobile) {
      out.push({ guardianId: g.id, channel: 'app', status: 'failed', deliveredAt: null, readAt: null });
      continue;
    }
    if (!g.receivesMessages) {
      out.push({ guardianId: g.id, channel: 'app', status: 'delivered', deliveredAt: d.now, readAt: null });
      continue;
    }
    const outcome = whatsappOutcome(g.mobile, true);
    if (outcome === 'none') {
      out.push({ guardianId: g.id, channel: 'whatsapp', status: 'failed', deliveredAt: null, readAt: null });
      continue;
    }
    const held = heldUntil(d);
    if (held !== null) {
      out.push({ guardianId: g.id, channel: outcome, status: 'delivered', deliveredAt: held, readAt: null });
      continue;
    }
    if (!d.wallet.take()) {
      out.push({ guardianId: g.id, channel: 'app', status: 'delivered', deliveredAt: d.now, readAt: null });
      continue;
    }
    out.push({ guardianId: g.id, channel: outcome, status: 'delivered', deliveredAt: d.now, readAt: null });
    if (d.sample.left > 0) {
      d.sample.left -= 1;
      sendMessage(outcome, g.mobile, NOTE_TEXTS.newNote(first));
    }
  }
  return out;
}

const officeOf = (db: MockDb, school: SchoolRecord, today: string): PersonRecord[] => {
  const ids = db.assignments.filter((a) => a.schoolId === school.id && a.roleKey === 'administrative_officer' && a.startsOn <= today && (!a.endsOn || a.endsOn >= today)).map((a) => a.personId);
  return [...new Set(ids)].map((i) => personById(db, i)).filter((p): p is PersonRecord => !!p);
};

/** Builds the recipients, sets the note Sent and tells the writer, the class teacher and the office when nobody could be reached (PV4). */
export function sendNote(d: Delivery, n: NoteRecord, today: string): void {
  const st = studentOfNote(d.db, n);
  if (!st) return;
  n.recipients = buildRecipients(d, st);
  n.status = 'sent';
  n.sentAt = d.now;
  n.history.push({ at: d.now, by: 'Campusly', kind: 'sent' });
  if (n.recipients.length === 0 || n.recipients.every((r) => r.status === 'failed')) {
    n.history.push({ at: d.now, by: 'Campusly', kind: 'undelivered' });
    const division = divisionById(d.db, n.divisionId);
    const t = division ? teachersOf(d.db, division, today) : undefined;
    const classTeacher = personById(d.db, (t?.cls ?? t?.co[0])?.personId);
    const text = NOTE_TEXTS.undelivered(nameOfStudent(st));
    const told = new Set<string>();
    for (const p of [personById(d.db, n.writerPersonId), classTeacher, ...officeOf(d.db, d.school, today)]) {
      if (!p || told.has(p.id)) continue;
      told.add(p.id);
      tellStaff(p, text);
    }
  }
}

/** Guardians of the child who are recipients and not blocked now: the people a withdrawal or a reply reaches. */
export function liveRecipients(db: MockDb, n: NoteRecord): GuardianRecord[] {
  return n.recipients.map((r) => guardianById(db, r.guardianId)).filter((g): g is GuardianRecord => !!g && !g.notesBlocked);
}

/** What the parent's chip counts: Sent notes of the year to this guardian that nobody in the family has acknowledged (A5). */
export function newNotesFor(db: MockDb, schoolId: string, st: StudentRecord, mobile: string): number {
  const g = guardiansOf(db, st).find((v) => v.mobile === mobile);
  if (!g || g.notesBlocked) return 0;
  const year = currentYearOf(db, schoolId);
  if (!year) return 0;
  return db.notes.filter((n) => n.schoolId === schoolId && n.yearId === year.id && n.studentId === st.id && n.status === 'sent' && n.recipients.some((r) => r.guardianId === g.id) && !hasOwnAck(n)).length;
}
