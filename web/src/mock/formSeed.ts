import type { AudienceType } from '@/api/dto/communication';
import { istDayStart } from '@/domain/communication';
import { addDays, closeMoment } from '@/domain/communicationForms';
import { circularAccess } from './circularAccess';
import { dayOf, releaseDue, recordRead, sendCircular, type CirX } from './circularService';
import type { CircularRecord, GuardianRecord, MockDb, SchoolRecord } from './db';
import { closeDueForm, putAnswer } from './formCore';

/**
 * Demo of Flow 14a-2 on Demo School Bopal, made by the real service so the numbers follow the rules:
 * - an open poll "PTM slot preference" for Classes 2 and 3, answered by about two thirds of the families; the Sharma family answered twice
 *   (the mother first, then the father), so the history shows a change;
 * - a closed poll "Summer camp interest" for Class 2, the Sharma family did not answer;
 * - an open consent form "Annual Day participation" for Class 2: a mix of answers, one answer changed, one paper slip recorded by the office;
 *   Aarav and Om Sharma have no answer yet, so the demo parent has one form waiting;
 * - a closed consent form "Museum visit" for Division 3-A with its three groups and one paper slip.
 * Answers are spread by a repeatable hash, never by chance. Only the first answer of a family counts as a read (answering opens the circular).
 */

const DEMO_SCHOOL = 'sch_bop';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const hash = (text: string): number => {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 100;
};

const morning = (now: number, daysAgo: number, hour = 10): number => Math.min(now - 5 * 60_000, istDayStart(now - daysAgo * DAY) + hour * HOUR);

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  yearId: string;
  now: number;
  /** Families of the demo parent Nirav Sharma. */
  mine: Set<string>;
}

const xFor = (c: Ctx, personId: string, role: string, at: number): CirX | null => {
  const person = c.db.people.find((p) => p.id === personId);
  const assignment = c.db.assignments.find((a) => a.personId === personId && a.roleKey === role && a.schoolId === c.school.id);
  if (!person || !assignment) return null;
  const today = dayOf(at);
  return { db: c.db, school: c.school, person, acc: circularAccess({ kind: 'school', assignment, person, db: c.db, today }, c.school), now: at, today };
};

const classIds = (c: Ctx, keys: string[]): string[] => c.db.classes.filter((v) => v.schoolId === c.school.id && v.yearId === c.yearId && keys.includes(v.key)).map((v) => v.id);

const guardianOf = (c: Ctx, familyId: string, nth = 0): GuardianRecord | undefined => {
  const list = c.db.guardians.filter((g) => g.familyId === familyId).sort((a, b) => Number(b.primary) - Number(a.primary));
  return list[nth] ?? list[0];
};

interface Spec {
  by: [string, string];
  daysAgo: number;
  kind: 'poll' | 'consent';
  title: string;
  body: string;
  type: AudienceType;
  ids: string[];
  channels: ('app' | 'whatsapp' | 'sms' | 'email')[];
  options?: string[];
  /** Days from the sending day to the closing date (negative is not allowed: the service refuses a past date). */
  closeAfterDays: number;
  /** Share (0 to 100) of the families or children who answered. */
  answered: number;
  /** Share of the answers that are "no consent" (consent form). */
  refused?: number;
  /** The family of the demo parent gives no answer (a form still waiting for them, or one they missed). */
  skipMine?: boolean;
}

/** Sends the form, releases its first steps, and gives it answers. */
function make(c: Ctx, s: Spec): CircularRecord | undefined {
  const at = morning(c.now, s.daysAgo);
  const x = xFor(c, s.by[0], s.by[1], at);
  if (!x) return undefined;
  try {
    const r = sendCircular(x, {
      kind: s.kind,
      title: s.title,
      body: s.body,
      audience: { type: s.type, ids: s.ids },
      channels: s.channels,
      attachments: [],
      ...(s.options ? { options: s.options } : {}),
      closeOn: addDays(dayOf(at), s.closeAfterDays),
      clientRequestId: `seed-form-${s.title}`,
    });
    const circ = c.db.circulars.find((v) => v.id === r.id);
    if (!circ || circ.status !== 'sent' || !circ.form) return circ;
    releaseDue(c.db, c.school, Math.min(c.now, at + 45 * 60_000));
    answerSome(c, circ, s);
    return circ;
  } catch {
    // a demo form that no longer fits the data is skipped
    return undefined;
  }
}

function answerSome(c: Ctx, circ: CircularRecord, s: Spec): void {
  const form = circ.form;
  if (!form) return;
  const last = Math.min(c.now, closeMoment(form.closesOn)) - 60_000;
  const consent = circ.kind === 'consent';
  const keys = consent ? form.studentIds : circ.familyIds;
  for (const key of keys) {
    const st = consent ? c.db.students.find((v) => v.id === key) : undefined;
    const familyId = st ? st.familyId : key;
    if (s.skipMine && c.mine.has(familyId)) continue;
    const v = hash(`${circ.id}|${key}`);
    if (v >= s.answered) continue;
    const g = guardianOf(c, familyId);
    if (!g || !circ.sentAt) continue;
    const at = Math.min(last, circ.sentAt + (20 + ((v * 37) % 2500)) * 60_000);
    const answer = consent ? (hash(`${key}|refuse`) < (s.refused ?? 12) ? 'no_consent' : 'consent') : (form.options[hash(`${key}|pick`) % form.options.length] ?? '');
    putAnswer(c.db, circ, { familyId, ...(consent ? { studentId: key } : {}) }, { answer, guardianId: g.id, guardianName: g.name, relation: g.relation, mobile: g.mobile, at, source: 'app' });
    recordRead(c.db, circ, { familyId, guardianId: g.id, channel: 'app', at });
  }
}

export function seedFormsDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  const nirav = db.people.find((p) => p.id === 'per_nirav');
  const mine = new Set(db.guardians.filter((g) => g.mobile === nirav?.mobile).map((g) => g.familyId));
  const c: Ctx = { db, school, yearId: year.id, now, mine };
  const principal: [string, string] = ['per_kiran', 'principal'];
  const office: [string, string] = ['per_rohan', 'administrative_officer'];

  // 1. the open poll: the Sharma family answered twice, the mother first
  const poll = make(c, { by: office, daysAgo: 3, kind: 'poll', title: 'PTM slot preference', body: 'The parent-teacher meeting for Classes 2 and 3 is on the coming weekend. Please choose the slot that suits you. One answer per family. You can change it until the poll closes.', type: 'class', ids: classIds(c, ['2', '3']), channels: ['app', 'whatsapp'], options: ['Saturday 10 am to 12 noon', 'Saturday 2 pm to 4 pm', 'Sunday 10 am to 12 noon'], closeAfterDays: 7, answered: 65, skipMine: true });
  const family = [...mine][0];
  if (poll?.form && family && nirav) {
    const second = guardianOf(c, family, 1);
    const first = guardianOf(c, family, 0);
    const opts = poll.form.options;
    const t = (poll.sentAt ?? now) + 3 * HOUR;
    if (second && first && second.id !== first.id) {
      putAnswer(db, poll, { familyId: family }, { answer: opts[0] ?? '', guardianId: second.id, guardianName: second.name, relation: second.relation, mobile: second.mobile, at: t, source: 'app' });
      putAnswer(db, poll, { familyId: family }, { answer: opts[2] ?? '', guardianId: first.id, guardianName: first.name, relation: first.relation, mobile: first.mobile, at: t + 20 * HOUR, source: 'app' });
      recordRead(db, poll, { familyId: family, guardianId: second.id, channel: 'app', at: t });
    }
  }

  // 2. the closed poll: the demo parent opened it and did not answer
  const closedPoll = make(c, { by: principal, daysAgo: 10, kind: 'poll', title: 'Summer camp interest', body: 'We plan a two-week summer camp in May for Class 2 with art, music and swimming. Please tell us if your child would join.', type: 'class', ids: classIds(c, ['2']), channels: ['app'], options: ['Yes, my child will join', 'No, my child will not join', 'Maybe, I need the fee first'], closeAfterDays: 4, answered: 78, skipMine: true });
  if (closedPoll && family) {
    const g = guardianOf(c, family);
    if (g) recordRead(db, closedPoll, { familyId: family, guardianId: g.id, channel: 'app', at: (closedPoll.sentAt ?? now) + 5 * HOUR });
  }

  // 3. the open consent form: a mix, one answer changed, one paper slip; the Sharma children have no answer yet
  const consent = make(c, { by: principal, daysAgo: 2, kind: 'consent', title: 'Annual Day participation', body: 'Your child is chosen to take part in the Annual Day programme on the 12th. Students stay until 4:30 pm on rehearsal days and are picked up from school. Please give your consent for your child to take part.', type: 'class', ids: classIds(c, ['2']), channels: ['app', 'whatsapp'], closeAfterDays: 7, answered: 62, refused: 10, skipMine: true });
  if (consent?.form) {
    const answered = consent.form.studentIds.filter((id) => db.circularResponses.some((r) => r.circularId === consent.id && r.studentId === id));
    const waiting = consent.form.studentIds.filter((id) => !db.circularResponses.some((r) => r.circularId === consent.id && r.studentId === id) && !mine.has(db.students.find((s) => s.id === id)?.familyId ?? ''));
    const changed = answered.find((id) => db.circularResponses.find((r) => r.circularId === consent.id && r.studentId === id)?.history[0]?.answer === 'consent');
    const asRohan = db.people.find((p) => p.id === 'per_rohan');
    if (changed) {
      const rec = db.circularResponses.find((r) => r.circularId === consent.id && r.studentId === changed);
      const st = db.students.find((s) => s.id === changed);
      const g = st ? (guardianOf(c, st.familyId, 1) ?? guardianOf(c, st.familyId, 0)) : undefined;
      const first = rec?.history[0];
      if (g && first) putAnswer(db, consent, { familyId: st?.familyId ?? '', studentId: changed }, { answer: 'no_consent', guardianId: g.id, guardianName: g.name, relation: g.relation, mobile: g.mobile, at: first.at + 6 * HOUR, source: 'app' });
    }
    const paper = waiting[0];
    const pst = db.students.find((s) => s.id === paper);
    const pg = pst ? guardianOf(c, pst.familyId) : undefined;
    if (pst && pg && asRohan) putAnswer(db, consent, { familyId: pst.familyId, studentId: pst.id }, { answer: 'consent', guardianId: pg.id, guardianName: pg.name, relation: pg.relation, mobile: pg.mobile, at: Math.min(now - 30 * 60_000, (consent.sentAt ?? now) + 30 * HOUR), source: 'office', receivedOn: dayOf(Math.min(now, (consent.sentAt ?? now) + 30 * HOUR)), scanName: 'annual-day-consent-slip.pdf', recordedBy: asRohan.name });
  }

  // 4. the closed consent form: three groups, one paper slip
  const division = db.divisions.find((d) => d.schoolId === school.id && d.yearId === year.id && d.name === 'A' && classIds(c, ['3']).includes(d.classId));
  const museum = division
    ? make(c, { by: principal, daysAgo: 8, kind: 'consent', title: 'Museum visit for Class 3-A', body: 'Class 3-A visits the Science Museum on Wednesday. The bus leaves at 8 am and returns at 1 pm. Please send a packed snack and give your consent.', type: 'division', ids: [division.id], channels: ['app'], closeAfterDays: 3, answered: 72, refused: 14 })
    : undefined;
  if (museum?.form) {
    const left = museum.form.studentIds.find((id) => !db.circularResponses.some((r) => r.circularId === museum.id && r.studentId === id));
    const st = db.students.find((s) => s.id === left);
    const g = st ? guardianOf(c, st.familyId) : undefined;
    const rohan = db.people.find((p) => p.id === 'per_rohan');
    if (st && g && rohan) putAnswer(db, museum, { familyId: st.familyId, studentId: st.id }, { answer: 'consent', guardianId: g.id, guardianName: g.name, relation: g.relation, mobile: g.mobile, at: closeMoment(museum.form.closesOn) + 2 * DAY, source: 'office', receivedOn: addDays(museum.form.closesOn, 2), scanName: 'museum-visit-slip.jpg', recordedBy: rohan.name });
  }

  // a form past its date is closed the way a read would have closed it
  for (const v of db.circulars) if (v.form) closeDueForm(v, now);
}
