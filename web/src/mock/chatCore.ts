import {
  CHAT_TEXTS,
  DEFAULT_CHAT_RULES,
  chatStateText,
  chatThreadState,
  fallbackDueAt,
  isReleasable,
  teacherRoleLabel,
  type ChatOversightMode,
  type ChatTeacherRole,
  type ChatThreadState,
} from '@/domain/chat';
import { IST_MS, quietEndAfter } from '@/domain/communication';
import { ARCHIVED_BANNER } from '@/domain/school';
import { stateOf } from './billingService';
import { guardiansOf } from './attendanceNotify';
import { defaultYear } from './calendarCore';
import { deliverToGuardians, guardiansOfFamilies, openWallet, rulesOf, type Wallet } from './communicationDelivery';
import { seedState, type AcademicYearRecord, type ChatMessageRecord, type ChatThreadRecord, type GuardianRecord, type MockDb, type PersonRecord, type SchoolRecord, type StaffRecord, type StudentRecord } from './db';
import { logEvent } from './services';
import { enrolmentOf } from './studentService';

/**
 * Flow 14a-4 shared pieces of parent-teacher chat: the settings of a school, who teaches a child, which guardians may use chat, the thread
 * record, and the two things the mock does "when somebody reads": release held messages (CH11) and send the WhatsApp or SMS note about a message
 * that stayed unread (CH13). Access is `chatAccess.ts`, writes `chatService.ts`, answers `chatViews.ts`.
 */

export const dayOf = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);
const SAMPLE_PER_RUN = 5;

/** What every service function of the flow receives. */
export interface ChatX {
  db: MockDb;
  school: SchoolRecord;
  now: number;
  today: string;
  /** The school lock (archived, suspended, payment stopped) when nothing can be written, else null. */
  lock: { code: string; message: string } | null;
}

/* ---------- settings ---------- */

export interface ChatRules {
  chatOn: boolean;
  chatOversight: ChatOversightMode;
  chatDeskFrom: string;
  chatDeskTo: string;
  parentsCanChat: boolean;
  chatWith: 'class_teacher' | 'all_teachers';
  quietFrom: string;
  quietTo: string;
}

/** The chat settings of a school with the defaults filled in (a record saved before the four fields existed has none). */
export function chatRulesOf(db: MockDb, schoolId: string): ChatRules {
  const r = rulesOf(db, schoolId);
  return {
    chatOn: r.chatOn ?? DEFAULT_CHAT_RULES.chatOn,
    chatOversight: r.chatOversight ?? DEFAULT_CHAT_RULES.chatOversight,
    chatDeskFrom: r.chatDeskFrom ?? DEFAULT_CHAT_RULES.chatDeskFrom,
    chatDeskTo: r.chatDeskTo ?? DEFAULT_CHAT_RULES.chatDeskTo,
    parentsCanChat: r.parentsCanChat,
    chatWith: r.chatWith,
    quietFrom: r.quietFrom,
    quietTo: r.quietTo,
  };
}

/** The school lock for a write (CH25): archived, suspended, or a subscription that has ended. A Read-only billing school keeps chat. */
export function chatLock(db: MockDb, school: SchoolRecord, now: number): ChatX['lock'] {
  if (school.status === 'archived') return { code: 'SCHOOL_ARCHIVED', message: ARCHIVED_BANNER };
  if (school.status === 'suspended') return { code: 'SCHOOL_SUSPENDED', message: 'This school is suspended. Contact Campusly support.' };
  if (stateOf(db, school, now) === 'blocked') return { code: 'PAYMENT_NEEDED', message: "This school's subscription has ended. An Owner can pay from Subscription and billing." };
  return null;
}

/* ---------- years, people, records ---------- */

export const currentYearOf = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');
/** The year the lists show: the Current one, else the nearest Upcoming, else the latest Closed. */
export const listYearOf = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => defaultYear(db, schoolId);

export const threadOf = (db: MockDb, schoolId: string, id: string | undefined): ChatThreadRecord | undefined => db.chatThreads.find((t) => t.id === id && t.schoolId === schoolId);
export const findThread = (db: MockDb, schoolId: string, yearId: string, studentId: string, staffId: string): ChatThreadRecord | undefined =>
  db.chatThreads.find((t) => t.schoolId === schoolId && t.yearId === yearId && t.studentId === studentId && t.staffId === staffId);
export const studentById = (db: MockDb, id: string): StudentRecord | undefined => db.students.find((s) => s.id === id);
export const staffById = (db: MockDb, id: string): StaffRecord | undefined => db.staff.find((s) => s.id === id);
export const personById = (db: MockDb, id: string | undefined): PersonRecord | undefined => db.people.find((p) => p.id === id);
export const staffNameOf = (db: MockDb, staffId: string): string => {
  const st = staffById(db, staffId);
  return st ? (personById(db, st.personId)?.name ?? staffId) : staffId;
};
export const childName = (st: StudentRecord): string => [st.firstName, st.middleName, st.lastName].filter(Boolean).join(' ');
export const guardianById = (db: MockDb, id: string): GuardianRecord | undefined => db.guardians.find((g) => g.id === id);

/**
 * The one place that lists the guardians who may use chat for a child (CHD12): a mobile number to sign in with, and not blocked by "Do not send
 * notes". If Flow 9 later adds a separate "Do not message" flag, change this function only.
 */
export const chatGuardiansOf = (db: MockDb, st: StudentRecord): GuardianRecord[] =>
  guardiansOf(db, st)
    .filter((g) => g.mobile !== '' && !g.notesBlocked)
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));

/** The division the child is in during the year, or undefined. */
export const divisionOfStudent = (db: MockDb, studentId: string, yearId: string) => {
  const en = enrolmentOf(db, studentId, yearId);
  return en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
};

/* ---------- who teaches a child (CH2, CH3, CH5) ---------- */

export interface TeacherEntry {
  staffId: string;
  role: ChatTeacherRole;
  subjectIds: string[];
}

const live = (r: { from: string; to?: string }, today: string): boolean => r.from <= today && (!r.to || r.to > today);
const RANK: Record<ChatTeacherRole, number> = { class_teacher: 0, co_class_teacher: 1, subject_teacher: 2 };

/**
 * Everyone who teaches a division today: the class teacher, the co-class teacher, the teachers with a live subject allocation and the teachers
 * in the latest published timetable of the division. A teacher who is the class teacher keeps that role. Staff who left are not listed.
 */
export function teachersOfDivision(db: MockDb, yearId: string, divisionId: string, today: string): TeacherEntry[] {
  const out = new Map<string, TeacherEntry>();
  const add = (staffId: string, role: ChatTeacherRole, subjectId?: string): void => {
    const st = staffById(db, staffId);
    if (!st || st.status === 'left') return;
    const cur = out.get(staffId);
    if (!cur) out.set(staffId, { staffId, role, subjectIds: subjectId ? [subjectId] : [] });
    else {
      if (RANK[role] < RANK[cur.role]) cur.role = role;
      if (subjectId && !cur.subjectIds.includes(subjectId)) cur.subjectIds.push(subjectId);
    }
  };
  for (const r of db.classTeachers) if (r.yearId === yearId && r.divisionId === divisionId && live(r, today)) add(r.staffId, r.role === 'class' ? 'class_teacher' : 'co_class_teacher');
  for (const a of db.subjectAllocations) if (a.yearId === yearId && a.divisionId === divisionId && live(a, today)) add(a.staffId, 'subject_teacher', a.subjectId);
  const versions = db.timetableVersions.filter((v) => v.yearId === yearId && v.divisionId === divisionId && v.status === 'published' && (!v.effectiveFrom || v.effectiveFrom <= today));
  const latest = versions.sort((a, b) => (b.version ?? 0) - (a.version ?? 0))[0];
  if (latest) for (const e of db.timetableEntries) if (e.versionId === latest.id && e.staffId) add(e.staffId, 'subject_teacher', e.subjectId);
  return [...out.values()];
}

/** Teachers of divisions, looked up once per request (a list of threads would otherwise scan the allocations for every row). */
export class TeachMemo {
  private cache = new Map<string, TeacherEntry[]>();
  constructor(
    readonly db: MockDb,
    readonly today: string,
  ) {}
  of(yearId: string, divisionId: string): TeacherEntry[] {
    const key = `${yearId}|${divisionId}`;
    let v = this.cache.get(key);
    if (!v) {
      v = teachersOfDivision(this.db, yearId, divisionId, this.today);
      this.cache.set(key, v);
    }
    return v;
  }
  entry(yearId: string, divisionId: string, staffId: string): TeacherEntry | undefined {
    return this.of(yearId, divisionId).find((t) => t.staffId === staffId);
  }
}

export const subjectNamesOf = (db: MockDb, ids: readonly string[]): string[] => ids.map((i) => db.subjects.find((s) => s.id === i)?.name ?? '').filter(Boolean).sort();

/* ---------- a thread's state (CH5) ---------- */

export interface ThreadFacts {
  state: ChatThreadState;
  stateText: string | null;
  yearCurrent: boolean;
  teacherLeft: boolean;
  teaches: boolean;
}

export function threadFacts(db: MockDb, t: ChatThreadRecord, memo: TeachMemo): ThreadFacts {
  const year = db.academicYears.find((y) => y.id === t.yearId);
  const yearCurrent = year?.status === 'current';
  const staff = staffById(db, t.staffId);
  const teacherLeft = !staff || staff.status === 'left';
  const d = divisionOfStudent(db, t.studentId, t.yearId);
  const teaches = !!d && !!memo.entry(t.yearId, d.id, t.staffId);
  const state = chatThreadState({ closed: !!t.closed, yearCurrent, teacherLeft, teaches });
  const st = studentById(db, t.studentId);
  const stateText = chatStateText(state, { yearCurrent, teacherName: staffNameOf(db, t.staffId), childFirstName: st?.firstName ?? 'the child' });
  return { state, stateText, yearCurrent, teacherLeft, teaches };
}

/* ---------- settling: release held messages and the outside note ---------- */

/** What a settle did, so "Run due steps" can count it. */
export interface Settled {
  delivered: number;
  notes: number;
}

const FREE: Wallet = { take: () => true, used: 0, close: () => undefined };

/** The oldest delivered message of the teacher that the family has not opened, or undefined. */
export const firstUnreadForParents = (t: ChatThreadRecord): ChatMessageRecord | undefined =>
  t.messages.filter((m) => m.side === 'teacher' && m.deliveredAt !== undefined && m.readAt === undefined).sort((a, b) => (a.deliveredAt ?? 0) - (b.deliveredAt ?? 0))[0];

function sendOutsideNote(db: MockDb, school: SchoolRecord, t: ChatThreadRecord, now: number, sample: { left: number }): void {
  const st = studentById(db, t.studentId);
  if (!st) return;
  const allowed = new Set(chatGuardiansOf(db, st).map((g) => g.id));
  const to = guardiansOfFamilies(db, [t.familyId]).filter((g) => allowed.has(g.guardianId));
  if (to.length === 0) return;
  const teacher = staffNameOf(db, t.staffId);
  const roleLabel = teacherLabelOf(db, t, new TeachMemo(db, dayOf(now)));
  const wallet = seedState.building ? FREE : openWallet(db, school.id);
  deliverToGuardians({
    db,
    school,
    wallet,
    sample,
    ownerId: t.id,
    title: '',
    body: '',
    step: 'first',
    mode: 'whatsapp',
    smsFallback: true,
    to,
    now,
    text: CHAT_TEXTS.notifyOutside(teacher, roleLabel),
    smsText: CHAT_TEXTS.notifyOutsideSms(school.name),
    record: false,
  });
  wallet.close('Chat message waiting notes', now);
}

/** "Class teacher" or "Mathematics teacher": the role now, else as at the start of the thread. */
export function teacherLabelOf(db: MockDb, t: ChatThreadRecord, memo: TeachMemo): string {
  const d = divisionOfStudent(db, t.studentId, t.yearId);
  const cur = d ? memo.entry(t.yearId, d.id, t.staffId) : undefined;
  const role = cur?.role ?? t.teacherRole;
  return labelOfRole(db, role, cur?.subjectIds ?? []);
}

export const labelOfRole = (db: MockDb, role: ChatTeacherRole, subjectIds: readonly string[]): string => teacherRoleLabel(role, subjectNamesOf(db, subjectIds));

/**
 * The mock has no clock, so this runs when somebody reads (any chat list, thread, unread or oversight call, and "Run due steps"): held messages
 * whose time has come are delivered at that time (CH11), and a message to a parent that stayed unread for `CHAT_FALLBACK_MINUTES` sends one
 * WhatsApp or SMS note per unread run (CH13). The note never carries the text or the child's name.
 */
export function settleChats(db: MockDb, school: SchoolRecord, now: number): Settled {
  const out: Settled = { delivered: 0, notes: 0 };
  const rules = chatRulesOf(db, school.id);
  const sample = { left: SAMPLE_PER_RUN };
  for (const t of db.chatThreads) {
    if (t.schoolId !== school.id) continue;
    for (const m of t.messages) {
      if (isReleasable(m, now)) {
        m.deliveredAt = m.heldUntil as number;
        out.delivered += 1;
      }
    }
    if (t.fallbackNotedAt !== undefined) continue;
    const first = firstUnreadForParents(t);
    if (!first || first.deliveredAt === undefined) continue;
    const due = fallbackDueAt(first.deliveredAt, (at) => quietEndAfter(at, rules.quietFrom, rules.quietTo));
    if (due > now) continue;
    t.fallbackNotedAt = due;
    sendOutsideNote(db, school, t, due, sample);
    logEvent('chat_note_sent', `Waiting note for thread ${t.id}`);
    out.notes += 1;
  }
  return out;
}
