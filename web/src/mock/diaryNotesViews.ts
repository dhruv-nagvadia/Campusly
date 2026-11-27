import type {
  NoteAcknowledgementDto,
  NoteCategoryOptionDto,
  NoteCheckDto,
  NoteCheckRowDto,
  NoteDetailDto,
  NoteDivisionOptionDto,
  NoteLimitsDto,
  NoteListDto,
  NoteListTab,
  NoteOptionsDto,
  NoteRowDto,
  NoteScope,
  NoteStudentOptionDto,
  NoteTemplatesDto,
  ParentNoteDto,
  ParentNoteRowDto,
  ParentNotesListDto,
} from '@/api/dto/diaryNotes';
import type { ApprovalInfoDto } from '@/api/dto/communication';
import { REASON_MAX, REASON_MIN } from '@/domain/communication';
import { classNumberOf } from '@/domain/diary';
import {
  APPROVAL_BANNER,
  APPROVER_WORDS,
  categoryBanner,
  CATEGORY_LABELS,
  needsApproval,
  NOTE_CATEGORIES,
  NOTE_PAGE_SIZE,
  NOTE_TEXT_MAX,
  NOTE_TEXT_MIN,
  PARENT_NOTE_PAGE_SIZE,
  previewOf,
  REMARK_MAX,
  REMARK_MIN,
  repliesLeft,
  REPLIES_PER_DAY,
  REPLY_MAX,
  TEMPLATE_MAX,
  TEMPLATE_MIN,
} from '@/domain/diaryNotes';
import { scopeLabel, type LeaderScope } from '@/domain/school';
import { requestNo } from '@/domain/approvals';
import { isGuardianOf, guardiansOf } from './attendanceNotify';
import { currentYear, labelOf, classOf } from './attendanceService';
import { deciderCheck } from './approvalService';
import type { AcademicYearRecord, DivisionRecord, GuardianRecord, MockDb, NoteRecord, SchoolRecord, StudentRecord } from './db';
import { isLeader, isTeacher, isTrustee, type DiaryAccess } from './diaryAccess';
import { diaryRulesOf, Memo, nameOfStudent, type DiaryX } from './diaryHomeworkService';
import {
  CLOSED,
  NO_DIVISION,
  NO_NOTES_PAGE,
  CLASS_TEACHERS_ONLY,
  NOT_A_WRITER,
  SELF_DECIDE,
  TEMPLATES_READ_ONLY,
  TRUSTEE_NO_NOTES,
  WITHDRAWN_BY_SCHOOL,
  canEditTemplates,
  canOpenCheck,
  canOpenNotes,
  canPhone,
  canSeeNote,
  canWithdrawNote,
  readsDivision,
  writableDivisionIds,
  writerRole,
} from './diaryNotesAccess';
import {
  approverPlan,
  Calendar,
  currentDivisionOf,
  daysSinceSent,
  divisionById,
  firstAck,
  guardianById,
  hasOwnAck,
  inQuiet,
  noteLock,
  openRequestOfNote,
  phoneAck,
  requestNoOf,
  seenOf,
  studentOfNote,
  yearOfNote,
} from './diaryNotesCore';
import { canTeacherReply, notRepliable, parentReplyDto, repliesToday, replyDto, staffReplies, templateDto } from './diaryNotesService';
import { forbidden, notFound } from './http';
import { enrolmentOf } from './studentService';

/** Flow 14b-II DTOs of notes to parents: write options, lists, detail, the Check list, templates and the parent's Notes. Rules are in diaryNotesService.ts. */

export const rollOf = (db: MockDb, n: NoteRecord): number | null => enrolmentOf(db, n.studentId, n.yearId)?.roll ?? null;

/** The year a list reads: the current year, or the latest closed one when none is current (read only). */
export function viewYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  return currentYear(db, schoolId) ?? db.academicYears.filter((y) => y.schoolId === schoolId && y.status === 'closed').sort((a, b) => (a.start < b.start ? 1 : -1))[0];
}

/** A role without a notes page answers 403 NOT_ALLOWED, with the Trustee's own words. */
export function requireNotesPage(acc: DiaryAccess): void {
  if (!canOpenNotes(acc)) throw forbidden('NOT_ALLOWED', isTrustee(acc) ? TRUSTEE_NO_NOTES : NO_NOTES_PAGE);
}

export const limitsOf = (maxVoiceSec: number): NoteLimitsDto => ({
  textMin: NOTE_TEXT_MIN,
  textMax: NOTE_TEXT_MAX,
  replyMax: REPLY_MAX,
  reasonMin: REASON_MIN,
  reasonMax: REASON_MAX,
  remarkMin: REMARK_MIN,
  remarkMax: REMARK_MAX,
  voiceSec: maxVoiceSec,
  templateMin: TEMPLATE_MIN,
  templateMax: TEMPLATE_MAX,
  repliesPerDay: REPLIES_PER_DAY,
});

/** Divisions a role may pick in a filter: a teacher's own and taught, a leader's scope, the office everywhere. */
export function filterDivisions(db: MockDb, school: SchoolRecord, acc: DiaryAccess): { id: string; label: string }[] {
  const year = currentYear(db, school.id);
  if (!year) return [];
  return db.divisions
    .filter((d) => d.schoolId === school.id && d.yearId === year.id)
    .filter((d) => (isTeacher(acc) ? acc.teachDivisions.has(d.id) || acc.ownDivisions.has(d.id) : readsDivision(db, acc, d)))
    .sort((a, b) => labelOf(db, a).localeCompare(labelOf(db, b), 'en', { numeric: true }))
    .map((d) => ({ id: d.id, label: labelOf(db, d) }));
}

/* ---------- one row ---------- */

export function noteRow(x: DiaryX, n: NoteRecord, cal: Calendar): NoteRowDto {
  const { db } = x;
  const st = studentOfNote(db, n);
  const seen = seenOf(n);
  const ack = firstAck(n);
  const visible = staffReplies(db, n, x.now);
  const last = visible[visible.length - 1];
  const division = divisionById(db, n.divisionId);
  return {
    id: n.id,
    studentId: n.studentId,
    studentName: st ? nameOfStudent(st) : '',
    roll: rollOf(db, n),
    divisionLabel: division ? labelOf(db, division) : '',
    category: n.category,
    status: n.status,
    language: n.language,
    preview: previewOf(n.text),
    hasVoice: n.voice !== null,
    writer: { id: n.writerPersonId, name: n.writerName },
    mine: n.writerPersonId === x.person.id,
    createdAt: n.createdAt,
    sentAt: n.sentAt,
    needsApproval: n.needsApproval,
    requestNo: requestNoOf(db, n),
    seen,
    seenBy: ack ? (guardianById(db, ack.guardianId)?.name ?? null) : null,
    seenAt: ack ? ack.at : null,
    daysSinceSent: daysSinceSent(n, cal),
    replyCount: visible.length,
    lastReplyAt: last ? last.sentAt : null,
    lastReplySide: last ? last.side : null,
    needsReply: n.status === 'sent' && !!last && last.side === 'parent',
  };
}

export const calendarOf = (x: DiaryX): Calendar => new Calendar(x.db, currentYear(x.db, x.school.id), x.today);

/* ---------- list (b8, b11) ---------- */

export interface NoteListQuery {
  scope?: string | undefined;
  tab?: string | undefined;
  category?: string | undefined;
  status?: string | undefined;
  seen?: string | undefined;
  studentId?: string | undefined;
  divisionId?: string | undefined;
  page?: string | undefined;
}

const TABS: readonly NoteListTab[] = ['sent', 'waiting', 'returned', 'needs_reply'];
const SCOPES: readonly NoteScope[] = ['mine', 'class', 'school'];

export function writeAnswer(x: DiaryX): { can: boolean; reason: string | null } {
  const { db, school, acc } = x;
  if (!isTeacher(acc)) return { can: false, reason: acc.kind === 'trust' ? TRUSTEE_NO_NOTES : NOT_A_WRITER };
  if (!currentYear(db, school.id)) return { can: false, reason: CLOSED };
  const rules = diaryRulesOf(db, school.id);
  if (acc.teachDivisions.size === 0) return { can: false, reason: NO_DIVISION };
  if (writableDivisionIds(acc, rules).length === 0) return { can: false, reason: CLASS_TEACHERS_ONLY };
  return { can: true, reason: null };
}

export function listDto(x: DiaryX, q: NoteListQuery): NoteListDto {
  const { db, school, acc, person } = x;
  requireNotesPage(acc);
  const hasClass = isTeacher(acc) && acc.ownDivisions.size > 0;
  const scope: NoteScope = SCOPES.includes(q.scope as NoteScope) ? (q.scope as NoteScope) : isTeacher(acc) ? 'mine' : 'school';
  if (scope === 'class' && !hasClass) throw forbidden('NOT_ALLOWED', 'Only the class teacher opens the notes of the class.');
  if (scope === 'school' && isTeacher(acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open all notes.');
  const tab: NoteListTab = TABS.includes(q.tab as NoteListTab) ? (q.tab as NoteListTab) : 'sent';
  const year = viewYear(db, school.id);
  const cal = new Calendar(db, year, x.today);
  const wanted = (n: NoteRecord): boolean => {
    if (!year || n.schoolId !== school.id || n.yearId !== year.id) return false;
    if (scope === 'mine') return n.writerPersonId === person.id;
    const current = currentDivisionOf(db, n);
    if (scope === 'class') return isTeacher(acc) && (acc.ownDivisions.has(n.divisionId) || (!!current && acc.ownDivisions.has(current.id)));
    return canSeeNote(db, acc, n, current);
  };
  const base = db.notes.filter(wanted).filter((n) => {
    if (q.category && n.category !== q.category) return false;
    if (q.status && n.status !== q.status) return false;
    if (q.studentId && n.studentId !== q.studentId) return false;
    if (q.divisionId && n.divisionId !== q.divisionId) return false;
    if (q.seen && seenOf(n) !== q.seen) return false;
    return true;
  });
  const needsReply = (n: NoteRecord): boolean => {
    if (n.status !== 'sent') return false;
    const v = staffReplies(db, n, x.now);
    return v.length > 0 && v[v.length - 1]?.side === 'parent';
  };
  const inTab = (n: NoteRecord, t: NoteListTab): boolean => {
    if (t === 'sent') return n.status === 'sent' || n.status === 'withdrawn';
    if (t === 'waiting') return n.status === 'awaiting';
    if (t === 'returned') return n.status === 'returned';
    return needsReply(n);
  };
  const tabs = { sent: 0, waiting: 0, returned: 0, needs_reply: 0 } satisfies Record<NoteListTab, number>;
  for (const t of TABS) tabs[t] = base.filter((n) => inTab(n, t)).length;
  const rows = base.filter((n) => inTab(n, tab)).sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt) || b.seq - a.seq);
  const page = Math.max(1, Number(q.page) || 1);
  const write = writeAnswer(x);
  return {
    scope,
    tab,
    tabs,
    items: rows.slice((page - 1) * NOTE_PAGE_SIZE, page * NOTE_PAGE_SIZE).map((n) => noteRow(x, n, cal)),
    total: rows.length,
    page,
    pageSize: NOTE_PAGE_SIZE,
    divisions: filterDivisions(db, school, acc),
    hasClassTab: hasClass,
    can: { write: write.can && !!year && year.status === 'current' },
    writeReason: write.can ? null : write.reason,
    readOnlyReason: year && year.status !== 'current' ? CLOSED : null,
  };
}

/* ---------- detail (b10) ---------- */

function approvalInfo(x: DiaryX, n: NoteRecord): { info: ApprovalInfoDto | null; names: string[] } {
  const { db } = x;
  const req = n.requestId ? db.approvalRequests.find((r) => r.id === n.requestId) : undefined;
  if (!req) return { info: null, names: [] };
  const decided = [...req.history].reverse().find((h) => h.kind === 'Approved' || h.kind === 'Rejected');
  let names = (req.approverIds ?? []).map((i) => db.people.find((p) => p.id === i)?.name ?? '').filter(Boolean);
  if (names.length === 0 && req.approverRole === 'principal') {
    names = db.assignments
      .filter((a) => a.roleKey === 'principal' && a.schoolId === req.schoolId && a.startsOn <= x.today && (!a.endsOn || a.endsOn >= x.today))
      .map((a) => db.people.find((p) => p.id === a.personId)?.name ?? '')
      .filter(Boolean);
  }
  let text: string;
  if (n.status === 'awaiting') text = `Waiting for ${names.length > 0 ? names.join(' or ') : req.approverRole === 'trustee' ? 'a Trustee' : 'the Principal'}`;
  else if (req.status === 'Approved') text = `Approved by ${decided?.actorName ?? ''}`.trim();
  else if (req.status === 'Rejected') text = `Returned by ${decided?.actorName ?? ''}`.trim();
  else text = 'Withdrawn by the writer';
  return {
    info: { requestId: req.id, requestNo: requestNo(req.seq), text, decidedBy: decided?.actorName ?? null, decidedAt: decided?.at ?? null },
    names: n.status === 'awaiting' ? names : [],
  };
}

/** The caller may decide this note right now (a named approver who is not the writer). */
export function canDecideNote(x: DiaryX, n: NoteRecord): boolean {
  if (x.acc.kind !== 'school' || n.status !== 'awaiting' || n.writerPersonId === x.person.id || noteLock(x.db, n)) return false;
  const req = openRequestOfNote(x.db, n);
  return !!req && req.id === n.requestId && deciderCheck(x.db, x.person, req, x.today).ok;
}

export function detailDto(x: DiaryX, n: NoteRecord): NoteDetailDto {
  const { db, acc, person } = x;
  const lock = noteLock(db, n);
  const cal = new Calendar(db, yearOfNote(db, n), x.today);
  const base = noteRow(x, n, cal);
  const division = divisionById(db, n.divisionId);
  const current = currentDivisionOf(db, n);
  const writer = n.writerPersonId === person.id;
  const { info, names } = approvalInfo(x, n);
  const undelivered = n.status === 'sent' && (n.recipients.length === 0 || n.recipients.every((r) => r.status === 'failed'));
  const ph = phoneAck(n);
  const edit = writer && (n.status === 'awaiting' || n.status === 'returned') && !lock;
  const send = writer && n.status === 'returned' && !lock;
  const withdrawCan = canWithdrawNote(db, acc, n) && n.status !== 'withdrawn' && !lock;
  const reply = canTeacherReply(db, acc, n) && notRepliable(db, n) === null;
  const phoneCan = n.status === 'sent' && !lock && !ph && !hasOwnAck(n) && (canPhone(db, acc, division, x.today) || (!!current && canPhone(db, acc, current, x.today)));
  const decide = canDecideNote(x, n);
  let replyReason: string | null = null;
  if (!reply) {
    if (n.status === 'withdrawn') replyReason = WITHDRAWN_BY_SCHOOL;
    else if (lock) replyReason = CLOSED;
    else if (n.status !== 'sent') replyReason = 'Only a note that was sent takes replies.';
    else replyReason = 'Only the writer answers.';
  }
  let actionReason: string | null = null;
  if (!edit && !withdrawCan) {
    if (lock) actionReason = CLOSED;
    else if (n.status === 'withdrawn') actionReason = 'This note is withdrawn.';
    else if (!writer) actionReason = 'Only the writer, the Principal or a coordinator in scope can change this note.';
    else if (n.status === 'sent') actionReason = 'A note that was sent cannot be edited.';
  }
  return {
    ...base,
    text: n.text,
    voice: n.voice,
    yearName: yearOfNote(db, n)?.name ?? '',
    approval: info,
    approverNames: names,
    returnedReason: n.returnedReason ?? null,
    withdrawnReason: n.withdrawnReason ?? null,
    withdrawnBy: n.withdrawnBy ?? null,
    withdrawnAt: n.withdrawnAt ?? null,
    recipients: n.recipients.map((r) => {
      const g = guardianById(db, r.guardianId);
      return { guardianId: r.guardianId, name: g?.name ?? '', relation: g?.relation ?? '', channel: r.channel, status: r.status, deliveredAt: r.deliveredAt, readAt: r.readAt };
    }),
    undelivered,
    acknowledgements: n.acks.map((a): NoteAcknowledgementDto => ({ guardianId: a.guardianId, name: guardianById(db, a.guardianId)?.name ?? null, at: a.at, source: a.source, recordedBy: a.recordedBy ?? null, remark: a.remark ?? null })),
    phone: ph ? { at: ph.at, by: ph.recordedBy ?? '', guardianName: guardianById(db, ph.guardianId)?.name ?? null, remark: ph.remark ?? '' } : null,
    thread: staffReplies(db, n, x.now).map((r) => replyDto(r, false)),
    history: n.history.map((h) => ({ at: h.at, by: h.by, kind: h.kind, reason: h.reason ?? null, before: h.before ?? null })),
    can: { edit, send, withdraw: withdrawCan, reply, decide, phone: phoneCan },
    decideReason: n.status === 'awaiting' && writer && !lock ? SELF_DECIDE : null,
    replyReason,
    actionReason,
    readOnlyReason: lock,
  };
}

/* ---------- Check before sending (b14) ---------- */

export function checkDto(x: DiaryX): NoteCheckDto {
  const { db, school, acc } = x;
  if (!canOpenCheck(acc)) throw forbidden('NOT_ALLOWED', isTrustee(acc) ? TRUSTEE_NO_NOTES : 'Your role does not check notes.');
  const year = currentYear(db, school.id);
  const wholeView = acc.kind === 'school' && (acc.role === 'principal' || acc.role === 'vice_principal');
  const rows: { row: NoteCheckRowDto; at: number }[] = [];
  for (const n of db.notes) {
    if (!year || n.schoolId !== school.id || n.yearId !== year.id || n.status !== 'awaiting') continue;
    if (!canSeeNote(db, acc, n, currentDivisionOf(db, n))) continue;
    const decidable = canDecideNote(x, n);
    if (!decidable && !wholeView) continue;
    const info = approvalInfo(x, n);
    const st = studentOfNote(db, n);
    const division = divisionById(db, n.divisionId);
    const at = [...n.history].reverse().find((h) => h.kind === 'sent_for_approval')?.at ?? n.createdAt;
    let reason: string | null = null;
    if (!decidable) reason = n.writerPersonId === x.person.id ? SELF_DECIDE : `Waiting for ${info.names.length > 0 ? info.names.join(' or ') : 'the Principal'}.`;
    rows.push({
      at,
      row: {
        noteId: n.id,
        requestNo: requestNoOf(db, n) ?? '',
        studentId: n.studentId,
        studentName: st ? nameOfStudent(st) : '',
        divisionLabel: division ? labelOf(db, division) : '',
        category: n.category,
        writer: { id: n.writerPersonId, name: n.writerName },
        at,
        text: n.text,
        language: n.language,
        voice: n.voice,
        canDecide: decidable,
        reason,
      },
    });
  }
  rows.sort((a, b) => Number(b.row.canDecide) - Number(a.row.canDecide) || a.at - b.at);
  return {
    items: rows.map((r) => r.row),
    total: rows.length,
    decidable: rows.filter((r) => r.row.canDecide).length,
    scopeLine: isLeader(acc) ? `Your scope: ${scopeLabel(acc.scope as LeaderScope)}` : null,
    readOnlyReason: year ? null : CLOSED,
  };
}

/* ---------- write options (b9) ---------- */

export function optionsDto(x: DiaryX, divisionId: string | undefined): NoteOptionsDto {
  const { db, school, acc, person } = x;
  requireNotesPage(acc);
  const year = currentYear(db, school.id);
  const rules = diaryRulesOf(db, school.id);
  const write = writeAnswer(x);
  const allowed = write.can && year ? writableDivisionIds(acc, rules) : [];
  const anyCheck = NOTE_CATEGORIES.some((c) => needsApproval(c, rules.approvalCategories));
  const divisions: NoteDivisionOptionDto[] = [];
  for (const id of allowed) {
    const d = divisionById(db, id);
    if (!d) continue;
    const key = classOf(db, d)?.key;
    divisions.push({
      divisionId: d.id,
      label: labelOf(db, d),
      classNumber: key ? classNumberOf(key) : 0,
      role: writerRole(acc, d.id) ?? 'subject_teacher',
      approverText: anyCheck ? APPROVER_WORDS[approverPlan(db, school, d, person.id, x.today).kind] : null,
    });
  }
  divisions.sort((a, b) => a.classNumber - b.classNumber || a.label.localeCompare(b.label));
  let students: NoteStudentOptionDto[] = [];
  let chosen: DivisionRecord | undefined;
  if (divisionId) {
    chosen = divisionById(db, divisionId);
    if (!chosen || chosen.schoolId !== school.id || !allowed.includes(chosen.id)) throw notFound('This division was not found.');
    students = new Memo(db).roll(chosen, x.today).map((r) => {
      const own = isGuardianOf(db, person, r.student);
      return { studentId: r.student.id, roll: r.roll, name: nameOfStudent(r.student), selectable: !own, reason: own ? 'Your own child. Another teacher writes this note.' : null };
    });
  }
  const words = chosen ? APPROVER_WORDS[approverPlan(db, school, chosen, person.id, x.today).kind] : 'the coordinator';
  const categories: NoteCategoryOptionDto[] = NOTE_CATEGORIES.map((c) => {
    const needs = needsApproval(c, rules.approvalCategories);
    return { category: c, label: CATEGORY_LABELS[c], needsApproval: needs, approvalBanner: needs ? APPROVAL_BANNER(words).replace('Behaviour notes', `${CATEGORY_LABELS[c]} notes`) : null, banner: categoryBanner(c) };
  });
  return {
    today: x.today,
    yearName: year?.name ?? null,
    canWrite: write.can && !!year,
    writeReason: write.can ? null : write.reason,
    divisions,
    divisionId: chosen?.id ?? null,
    students,
    categories,
    templates: db.noteTemplates.filter((t) => t.schoolId === school.id && t.active).map(templateDto),
    maxStudents: rules.maxStudentsPerNote,
    limits: limitsOf(rules.maxVoiceSec),
  };
}

/* ---------- templates (b15) ---------- */

export function templatesDto(x: DiaryX): NoteTemplatesDto {
  const { db, school, acc } = x;
  requireNotesPage(acc);
  const order = (c: string): number => (NOTE_CATEGORIES as readonly string[]).indexOf(c);
  const items = db.noteTemplates
    .filter((t) => t.schoolId === school.id)
    .sort((a, b) => order(a.category) - order(b.category) || a.language.localeCompare(b.language) || a.id.localeCompare(b.id))
    .map(templateDto);
  const edit = canEditTemplates(acc);
  return { items, can: { edit }, readOnlyReason: edit ? null : TEMPLATES_READ_ONLY, limits: { templateMin: TEMPLATE_MIN, templateMax: TEMPLATE_MAX } };
}

/* ---------- the parent (b16, b17) ---------- */

const WITHDRAWN_TEXT = 'This note was withdrawn by the school';
const ownAck = (n: NoteRecord, g: GuardianRecord): boolean => n.acks.some((a) => a.guardianId === g.id && a.source !== 'phone');

function parentRow(db: MockDb, n: NoteRecord, g: GuardianRecord): ParentNoteRowDto {
  const first = firstAck(n);
  const lastReply = n.replies[n.replies.length - 1];
  const withdrawn = n.status === 'withdrawn';
  return {
    id: n.id,
    studentId: n.studentId,
    category: n.category,
    status: withdrawn ? 'withdrawn' : 'sent',
    writerName: n.writerName,
    sentAt: n.sentAt ?? n.createdAt,
    text: withdrawn ? null : n.text,
    language: n.language,
    voice: withdrawn ? null : n.voice,
    withdrawnText: withdrawn ? WITHDRAWN_TEXT : null,
    acknowledged: hasOwnAck(n),
    acknowledgedBy: first ? (guardianById(db, first.guardianId)?.name ?? null) : null,
    acknowledgedAt: first ? first.at : null,
    youAcknowledged: ownAck(n, g),
    replyCount: n.replies.length,
    lastReplyAt: lastReply ? lastReply.sentAt : null,
  };
}

/** The notes this guardian may read for the child in a year: Sent or Withdrawn, and the guardian was a recipient (PV1, PV2). */
export const parentNotesOf = (db: MockDb, schoolId: string, yearId: string, st: StudentRecord, g: GuardianRecord): NoteRecord[] =>
  db.notes.filter((n) => n.schoolId === schoolId && n.yearId === yearId && n.studentId === st.id && (n.status === 'sent' || n.status === 'withdrawn') && n.recipients.some((r) => r.guardianId === g.id));

export function parentListDto(db: MockDb, school: SchoolRecord, st: StudentRecord, g: GuardianRecord, q: { page?: string | undefined }): ParentNotesListDto {
  const year = viewYear(db, school.id);
  const en = year ? enrolmentOf(db, st.id, year.id) : undefined;
  const d = en?.divisionId ? divisionById(db, en.divisionId) : undefined;
  const list = year ? parentNotesOf(db, school.id, year.id, st, g).sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt) || b.seq - a.seq) : [];
  const page = Math.max(1, Number(q.page) || 1);
  return {
    studentId: st.id,
    childName: nameOfStudent(st),
    divisionLabel: d ? labelOf(db, d) : '',
    yearName: year?.name ?? null,
    items: list.slice((page - 1) * PARENT_NOTE_PAGE_SIZE, page * PARENT_NOTE_PAGE_SIZE).map((n) => parentRow(db, n, g)),
    total: list.length,
    page,
    pageSize: PARENT_NOTE_PAGE_SIZE,
    unacknowledged: list.filter((n) => n.status === 'sent' && !hasOwnAck(n)).length,
    readOnlyReason: year && year.status !== 'current' ? CLOSED : null,
  };
}

export function parentDetailDto(db: MockDb, school: SchoolRecord, st: StudentRecord, g: GuardianRecord, n: NoteRecord, now: number): ParentNoteDto {
  const year = db.academicYears.find((y) => y.id === n.yearId);
  const en = enrolmentOf(db, st.id, n.yearId);
  const d = en?.divisionId ? divisionById(db, en.divisionId) : undefined;
  const why = notRepliable(db, n);
  const youAck = ownAck(n, g);
  const family = guardiansOf(db, st);
  let acknowledgeReason: string | null = null;
  if (n.status === 'withdrawn') acknowledgeReason = WITHDRAWN_BY_SCHOOL;
  else if (noteLock(db, n)) acknowledgeReason = CLOSED;
  else if (youAck) acknowledgeReason = 'You have already acknowledged this note.';
  return {
    ...parentRow(db, n, g),
    studentName: nameOfStudent(st),
    divisionLabel: d ? labelOf(db, d) : '',
    thread: n.replies.map((r) => parentReplyDto(db, n, r, g, now)),
    acknowledgements: n.acks
      .filter((a) => a.source !== 'phone')
      .map((a) => ({ name: family.find((v) => v.id === a.guardianId)?.name ?? '', at: a.at, you: a.guardianId === g.id })),
    canAcknowledge: acknowledgeReason === null,
    acknowledgeReason,
    canReply: why === null,
    replyReason: why,
    replyMax: REPLY_MAX,
    repliesLeftToday: repliesLeft(repliesToday(n, g, now)),
    quietHoursLine: inQuiet(db, school.id, now) && year?.status === 'current' ? 'Replies sent at night reach the teacher in the morning.' : null,
    readLine: 'The teacher can see that you have read it',
  };
}
