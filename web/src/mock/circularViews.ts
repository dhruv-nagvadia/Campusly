import { calendarLinkOfCircular } from './calendarViews';
import type {
  ApprovalInfoDto,
  AudienceChoiceDto,
  AudienceCountDto,
  AudienceOptionsDto,
  AudienceType,
  CircularChannel,
  CircularDetailDto,
  CircularListDto,
  CircularRowDto,
  CommunicationHomeDto,
  CommunicationRulesResultDto,
  CreditsDto,
  FamilyReadListDto,
  FamilyReadRowDto,
  FamilyReadState,
  GuardianReadDto,
  NoticeRowDto,
  NoticesDto,
  ParentCircularDto,
  ParentCircularListDto,
  ParentCircularRowDto,
  PublicCircularDto,
  SenderDto,
  StepDto,
  StudentNoticeDto,
  StudentNoticeRowDto,
  StudentNoticesDto,
  UndeliveredDto,
  UndeliveredRowDto,
} from '@/api/dto/communication';
import { requestNo } from '@/domain/approvals';
import { DEFAULT_CHAT_RULES } from '@/domain/chat';
import {
  ALL_REACHED,
  BODY_MAX,
  creditWarning,
  deliverySummary,
  estimateCredits,
  isLowBalance,
  meanPercent,
  readPercent,
  rulesPreview,
  stepLabel,
  TEXTS,
  TITLE_MAX,
} from '@/domain/communication';
import { CLASS_LABELS, classIndex, scopeLabel, type ClassKey } from '@/domain/school';
import { deciderCheck, openRequestOf } from './approvalService';
import {
  approversFor,
  audienceReason,
  canMarkEmergency,
  canRemindRole,
  canSeeCircular,
  canSeeCredits,
  canSaveRules,
  canWithdrawCircular,
  composeReason,
  isOffice,
  isTeacher,
  needsApproval,
  seesMobiles,
  TRUSTEE_READ,
  type CirAccess,
} from './circularAccess';
import { circularOf, dayOf, isOut, isStaffNotice, readCountOf, readFamilySet, readsOf, remindState, type CirX } from './circularService';
import { creditsRecOf, guardiansOfFamilies, resolveAudience, rulesRecordOf } from './communicationDelivery';
import type { CircularRecord, EnrolmentRecord, GuardianRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { divisionLabelOf } from './studentRules';
import { answerStateOf, formBrief } from './formCore';
import { kindsOf } from './formAccess';

/** The DTOs of Flow 14a-1 (contract: src/api/dto/communication.ts). The server rules are in `circularService.ts`. */

const HOUR = 3_600_000;
const LIST_PAGE = 20;
export const FAMILY_PAGE = 25;
const PREVIEW = 140;

export const TAGS: Record<string, string | null> = { awaiting: 'Awaiting approval', sent: null, returned: 'Returned', withdrawn: 'Withdrawn', cancelled: 'Cancelled' };

const senderOf = (c: CircularRecord): SenderDto => ({ id: c.senderPersonId, name: c.senderName, role: c.senderRole });
const channelWord = (ch: CircularChannel): string => (ch === 'app' ? 'App' : ch === 'whatsapp' ? 'WhatsApp' : ch === 'sms' ? 'SMS' : 'Email');
export const channelsText = (list: readonly CircularChannel[]): string => list.map(channelWord).join(', ');

/** "98250 XXXXX": the first five digits only, for everyone but the office. */
export const maskedMobile = (m: string): string => (m.length >= 10 ? `${m.slice(0, 5)} XXXXX` : m ? 'XXXXX' : '');

/* ---------- list ---------- */

export function rowDto(db: MockDb, c: CircularRecord): CircularRowDto {
  const staff = isStaffNotice(c);
  const total = staff ? c.staffIds.length : c.familyIds.length;
  const out = isOut(c);
  const read = out ? readCountOf(db, c) : 0;
  return {
    id: c.id,
    number: c.number,
    at: c.sentAt ?? c.createdAt,
    title: c.title,
    kind: c.kind,
    audienceLabel: c.audienceLabel,
    families: staff ? 0 : c.familyIds.length,
    staff: staff ? c.staffIds.length : 0,
    sender: senderOf(c),
    channels: c.channels,
    status: c.status,
    emergency: c.emergency,
    urgent: c.urgent,
    readPercent: out ? readPercent(read, total) : null,
    readCount: read,
    tag: TAGS[c.status] ?? null,
    ...(c.form ? { form: formBrief(db, c) as NonNullable<ReturnType<typeof formBrief>> } : {}),
  };
}

/** The circulars of the school this caller may see (R43), newest first. */
export function visibleCirculars(x: CirX): CircularRecord[] {
  return x.db.circulars.filter((c) => c.schoolId === x.school.id && canSeeCircular(x.db, x.acc, c)).sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt) || b.seq - a.seq);
}

const readAt24h = (db: MockDb, c: CircularRecord): number => {
  const until = (c.sentAt ?? 0) + 24 * HOUR;
  const fams = new Set<string>();
  for (const r of readsOf(db, c.id)) if (r.familyId && r.at <= until) fams.add(r.familyId);
  return fams.size;
};

export function listDto(x: CirX, q: { kind?: string; status?: string; classId?: string; q?: string; page?: string }): CircularListDto {
  const { db, school, acc } = x;
  const all = visibleCirculars(x);
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const term = year?.terms.find((t) => t.start <= x.today && x.today <= t.end);
  const from = term?.start ?? year?.start ?? '0000-00-00';
  const inTerm = (c: CircularRecord): boolean => c.status === 'sent' && dayOf(c.sentAt ?? 0) >= from;
  const aged = all.filter((c) => inTerm(c) && !isStaffNotice(c) && c.familyIds.length > 0 && x.now - (c.sentAt ?? 0) >= 24 * HOUR);
  const text = (q.q ?? '').trim().toLowerCase();
  let rows = all;
  if (q.kind) rows = rows.filter((c) => c.kind === q.kind);
  if (q.status) rows = rows.filter((c) => c.status === q.status);
  if (q.classId) {
    const cls = db.classes.find((c) => c.id === q.classId);
    rows = rows.filter((c) => c.audience.type === 'school' || (c.audience.type === 'class' && c.audience.ids.includes(q.classId ?? '')) || (c.audience.type === 'division' && c.audience.ids.some((d) => db.divisions.find((v) => v.id === d)?.classId === cls?.id)));
  }
  if (text) rows = rows.filter((c) => c.title.toLowerCase().includes(text) || c.number.toLowerCase().includes(text) || c.audienceLabel.toLowerCase().includes(text));
  const page = Math.max(1, Number.parseInt(q.page ?? '1', 10) || 1);
  const why = composeReason(acc);
  return {
    tiles: {
      sentThisTerm: all.filter(inTerm).length,
      averageReadPercent: meanPercent(aged.map((c) => readPercent(readAt24h(db, c), c.familyIds.length) ?? 0)),
      waitingForApproval: all.filter((c) => c.status === 'awaiting').length,
    },
    items: rows.slice((page - 1) * LIST_PAGE, page * LIST_PAGE).map((c) => rowDto(db, c)),
    total: rows.length,
    page,
    pageSize: LIST_PAGE,
    can: { send: why === null },
    sendReason: why,
    own: isTeacher(acc),
  };
}

/* ---------- families (a3) ---------- */

export const studentsOfFamily = (db: MockDb, school: SchoolRecord, yearId: string, familyId: string): { st: StudentRecord; en: EnrolmentRecord | undefined }[] =>
  db.students
    .filter((s) => s.schoolId === school.id && s.familyId === familyId)
    .map((st) => ({ st, en: db.enrolments.find((e) => e.studentId === st.id && e.yearId === yearId && (e.status === 'active' || e.status === 'detained')) }))
    .filter((v) => !!v.en)
    .sort((a, b) => a.st.admissionNo.localeCompare(b.st.admissionNo));

export function studentLabels(db: MockDb, school: SchoolRecord, yearId: string, familyId: string): string {
  return studentsOfFamily(db, school, yearId, familyId)
    .map(({ st, en }) => `${st.firstName} ${(en?.divisionId ? divisionLabelOf(db, en.divisionId) : null) ?? CLASS_LABELS[db.classes.find((c) => c.id === en?.classId)?.key as ClassKey] ?? ''}`.trim())
    .join(', ');
}

interface FamilyFacts {
  row: FamilyReadRowDto;
}

function guardianState(db: MockDb, c: CircularRecord, g: GuardianRecord, reads: ReturnType<typeof readsOf>): GuardianReadDto {
  const read = reads.find((r) => r.familyId === g.familyId && r.guardianId === g.id);
  const rows = db.circularDeliveries.filter((d) => d.circularId === c.id && d.guardianId === g.id);
  const delivered = [...rows].reverse().find((d) => d.status === 'delivered');
  const failed = rows.length > 0 && !delivered;
  let state: FamilyReadState;
  let channel: CircularChannel | null = null;
  let at: number | null = null;
  if (read) {
    state = 'read';
    channel = read.channel;
    at = read.at;
  } else if (delivered) {
    state = 'delivered';
    channel = delivered.channel;
    at = delivered.at;
  } else if (failed) state = 'failed';
  else if (g.mobile) {
    state = 'delivered';
    channel = 'app';
    at = c.sentAt;
  } else state = 'not_delivered';
  return { name: g.name, relation: g.relation, mobile: g.mobile, state, channel, at };
}

export function familyRows(db: MockDb, school: SchoolRecord, c: CircularRecord): FamilyFacts[] {
  const reads = readsOf(db, c.id);
  const readSet = readFamilySet(db, c.id);
  return c.familyIds.map((fid) => {
    const guardians = db.guardians.filter((g) => g.familyId === fid && g.receivesMessages).map((g) => guardianState(db, c, g, reads));
    let state: FamilyReadState;
    if (readSet.has(fid)) state = 'read';
    else if (guardians.some((g) => g.state === 'delivered')) state = 'delivered';
    else if (guardians.some((g) => g.state === 'failed')) state = 'failed';
    else state = 'not_delivered';
    return { row: { familyId: fid, studentLabels: studentLabels(db, school, c.yearId, fid), guardians, state } };
  });
}

const familyCounts = (rows: FamilyFacts[]): FamilyReadListDto['counts'] => ({
  read: rows.filter((r) => r.row.state === 'read').length,
  delivered: rows.filter((r) => r.row.state === 'delivered').length,
  failed: rows.filter((r) => r.row.state === 'failed').length,
  notDelivered: rows.filter((r) => r.row.state === 'not_delivered').length,
});

const maskGuardians = (row: FamilyReadRowDto, mobiles: boolean): FamilyReadRowDto => ({ ...row, guardians: row.guardians.map((g) => ({ ...g, mobile: mobiles ? g.mobile : maskedMobile(g.mobile) })) });

export function familiesDto(x: CirX, c: CircularRecord, state: string | undefined, pageText: string | undefined): FamilyReadListDto {
  const rows = familyRows(x.db, x.school, c);
  const picked = rows.filter((r) => !state || r.row.state === state);
  const page = Math.max(1, Number.parseInt(pageText ?? '1', 10) || 1);
  const mobiles = seesMobiles(x.acc);
  return {
    items: picked.slice((page - 1) * FAMILY_PAGE, page * FAMILY_PAGE).map((r) => maskGuardians(r.row, mobiles)),
    total: picked.length,
    page,
    pageSize: FAMILY_PAGE,
    counts: familyCounts(rows),
  };
}

const csvCell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The CSV of families who have not read it. Mobile numbers are full only for the Administrative Officer and the Principal (R21). */
export function unreadCsv(x: CirX, c: CircularRecord): { fileName: string; csv: string } {
  const mobiles = seesMobiles(x.acc);
  const lines = [['Students', 'Guardian', 'Relation', 'Mobile', 'Status'].join(',')];
  for (const { row } of familyRows(x.db, x.school, c)) {
    if (row.state === 'read') continue;
    const gs = row.guardians.length > 0 ? row.guardians : [{ name: '', relation: '', mobile: '', state: row.state } as GuardianReadDto];
    for (const g of gs) lines.push([row.studentLabels, g.name, g.relation, mobiles ? g.mobile : maskedMobile(g.mobile), g.state === 'delivered' ? 'Not read' : g.state === 'failed' ? 'Could not deliver' : g.state === 'not_delivered' ? 'No number' : 'Not read'].map(csvCell).join(','));
  }
  return { fileName: `unread-${c.number.replace(/\//g, '-')}.csv`, csv: `${lines.join('\n')}\n` };
}

/* ---------- detail (a3, a6) ---------- */

function approvalInfo(x: CirX, c: CircularRecord): ApprovalInfoDto | null {
  const req = c.requestId ? x.db.approvalRequests.find((r) => r.id === c.requestId) : undefined;
  if (!req) return null;
  const decided = [...req.history].reverse().find((h) => h.kind === 'Approved' || h.kind === 'Rejected');
  const names = (req.approverIds ?? []).map((i) => x.db.people.find((p) => p.id === i)?.name ?? '').filter(Boolean);
  let text: string;
  if (c.status === 'awaiting') text = `Waiting for ${names.length > 0 ? names.join(' or ') : 'the Principal'}`;
  else if (req.status === 'Approved') text = `Approved by ${decided?.actorName ?? ''}`.trim();
  else if (req.status === 'Rejected') text = `Returned by ${decided?.actorName ?? ''}`.trim();
  else text = 'Drawn back by the writer';
  return { requestId: req.id, requestNo: requestNo(req.seq), text, decidedBy: decided?.actorName ?? null, decidedAt: decided?.at ?? null };
}

const stepDtos = (c: CircularRecord): StepDto[] => {
  let reminders = 0;
  return c.steps.map((s) => {
    if (s.key === 'reminder') reminders += 1;
    return { key: s.key, label: stepLabel(s.key, c.channels, reminders), dueAt: s.dueAt, doneAt: s.doneAt, sent: s.sent, failed: s.failed, held: s.held, ...(s.waitingForCredits ? { waitingForCredits: true } : {}) };
  });
};

export function detailDto(x: CirX, c: CircularRecord): CircularDetailDto {
  const { db, school, acc, now } = x;
  const rules = rulesRecordOf(db, school.id).rules;
  const staff = isStaffNotice(c);
  const out = isOut(c);
  const total = staff ? c.staffIds.length : c.familyIds.length;
  const read = out ? readCountOf(db, c) : 0;
  const reads = readsOf(db, c.id);
  const byChannel = { app: 0, whatsapp: 0, sms: 0, email: 0, notRead: 0 };
  for (const r of reads) byChannel[r.channel] += 1;
  byChannel.notRead = Math.max(total - read, 0);
  const fam = staff || !out ? [] : familyRows(db, school, c);
  const rem = remindState(db, c, rules, now);
  const reminders = c.steps.filter((s) => s.key === 'reminder');
  const mine = c.senderPersonId === acc.personId;
  const corrected = db.circulars.find((v) => v.correctsId === c.id && v.status !== 'cancelled' && v.status !== 'returned');
  const base = rowDto(db, c);
  const corrects = c.correctsId ? circularOf(db, school.id, c.correctsId) : undefined;
  const sendOk = composeReason(acc) === null;
  return {
    ...base,
    body: c.body,
    attachments: c.attachments,
    steps: stepDtos(c),
    delivery: {
      families: total,
      read,
      byChannel,
      notDelivered: fam.filter((f) => f.row.state === 'failed' || f.row.state === 'not_delivered').length,
      reminders: { sent: reminders.length, max: rules.maxReminders, nextAt: rem.nextAt },
      summary: out ? deliverySummary(read, total, staff ? 'staff' : 'families') : '',
    },
    approval: approvalInfo(x, c),
    returnedReason: c.returnedReason ?? null,
    withdrawnReason: c.withdrawnReason ?? null,
    withdrawnBy: c.withdrawnBy ?? null,
    corrects: corrects ? { id: corrects.id, title: corrects.title } : null,
    correctedBy: corrected ? { id: corrected.id, title: corrected.title } : null,
    audience: c.audience,
    emergency: c.emergency,
    history: c.history,
    can: {
      edit: c.status === 'returned' && mine && sendOk,
      cancel: c.status === 'awaiting' && mine,
      withdraw: canWithdrawCircular(acc, c),
      remind: c.status === 'sent' && !staff && canRemindRole(acc, c, db),
      correct: c.status === 'sent' && !staff && sendOk && (mine || isOffice(acc)),
      seeFamilies: out && !staff && canSeeCircular(db, acc, c),
      seeMobiles: seesMobiles(acc),
    },
    remindReason: c.status === 'sent' && !staff ? rem.reason : null,
    readOnlyReason: acc.kind === 'trust' ? TRUSTEE_READ : null,
    ...(staff ? { staffNoLogin: staffWithoutLogin(db, c) } : {}),
    ...(c.kind === 'poll' && c.form ? { options: c.form.options } : {}),
    calendarEntry: calendarLinkOfCircular(db, c, false),
  };
}

/** Staff of a staff notice who have no way to sign in: no person record with a mobile, or a login that was never given. */
function staffWithoutLogin(db: MockDb, c: CircularRecord): number {
  return c.staffIds.filter((id) => {
    const st = db.staff.find((s) => s.id === id);
    const p = st && db.people.find((v) => v.id === st.personId);
    return !p || !p.mobile || p.status === 'no_login' || p.status === 'left';
  }).length;
}

/* ---------- could not deliver (a5) ---------- */

export function undeliveredDto(x: CirX, circularId: string | undefined): UndeliveredDto {
  const { db, school, acc } = x;
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const mobiles = seesMobiles(acc);
  const one = circularId ? circularOf(db, school.id, circularId) : undefined;
  const items: UndeliveredRowDto[] = [];
  const families = new Set<string>();
  if (one) for (const f of one.familyIds) families.add(f);
  else if (year) for (const e of db.enrolments) if (e.schoolId === school.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained')) { const st = db.students.find((s) => s.id === e.studentId); if (st) families.add(st.familyId); }
  const sent = db.circulars.filter((c) => c.schoolId === school.id && c.status === 'sent' && !isStaffNotice(c)).sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0));
  for (const fid of [...families].sort()) {
    const gs = db.guardians.filter((g) => g.familyId === fid);
    const reach = guardiansOfFamilies(db, [fid]);
    const sts = studentsOfFamily(db, school, year?.id ?? '', fid);
    const first = sts[0]?.st;
    const lead = gs.find((g) => g.primary) ?? gs[0];
    let reason: UndeliveredRowDto['reason'] | null = null;
    let owner: CircularRecord | undefined;
    if (!gs.some((g) => g.mobile)) reason = 'no_mobile';
    else if (reach.length === 0 && !gs.some((g) => g.receivesMessages && g.mobile)) reason = 'not_receiving';
    else {
      // every attempt failed and nobody read it
      const pool = one ? [one] : sent;
      owner = pool.find((c) => c.familyIds.includes(fid) && !readFamilySet(db, c.id).has(fid) && db.circularDeliveries.some((d) => d.circularId === c.id && d.familyId === fid) && !db.circularDeliveries.some((d) => d.circularId === c.id && d.familyId === fid && d.status === 'delivered'));
      if (owner) reason = 'all_failed';
    }
    if (!reason || !lead || !first) continue;
    const text = reason === 'no_mobile' ? 'No mobile number on file.' : reason === 'not_receiving' ? 'No guardian is set to receive messages.' : 'WhatsApp and SMS could not be delivered.';
    items.push({
      familyId: fid,
      studentLabels: studentLabels(db, school, year?.id ?? '', fid),
      guardianName: lead.name,
      relation: lead.relation,
      mobile: mobiles ? lead.mobile : maskedMobile(lead.mobile),
      reason,
      reasonText: text,
      circularId: owner?.id ?? one?.id ?? null,
      circularTitle: owner?.title ?? one?.title ?? null,
      fixHref: `/schools/${school.id}/students/${first.id}`,
    });
  }
  return { items, total: items.length, summary: items.length === 0 ? ALL_REACHED : TEXTS.unreachable(items.length) };
}

/* ---------- staff notices (a8) ---------- */

export function noticesDto(x: CirX): NoticesDto {
  const { db, school, acc } = x;
  if (!acc.staffId) return { items: [], unread: 0 };
  const staffId = acc.staffId;
  const mine = db.circulars.filter((c) => c.schoolId === school.id && isStaffNotice(c) && isOut(c) && c.staffIds.includes(staffId)).sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0));
  const readIds = new Set(db.circularReads.filter((r) => r.staffId === staffId).map((r) => r.circularId));
  const items: NoticeRowDto[] = mine.map((c) => ({
    id: c.id,
    number: c.number,
    at: c.sentAt ?? c.createdAt,
    title: c.title,
    body: c.body,
    sender: senderOf(c),
    emergency: c.emergency,
    attachments: c.attachments,
    unread: c.status === 'sent' && !readIds.has(c.id),
    tag: TAGS[c.status] ?? null,
  }));
  return { items, unread: items.filter((i) => i.unread).length };
}

/* ---------- rules, credits, home, composer helpers ---------- */

export function rulesDto(x: CirX, lockReason: string | null): CommunicationRulesResultDto {
  const rec = rulesRecordOf(x.db, x.school.id);
  const edit = canSaveRules(x.acc) && !lockReason;
  const rules = { ...rec.rules, chatOn: rec.rules.chatOn ?? DEFAULT_CHAT_RULES.chatOn, chatOversight: rec.rules.chatOversight ?? DEFAULT_CHAT_RULES.chatOversight, chatDeskFrom: rec.rules.chatDeskFrom ?? DEFAULT_CHAT_RULES.chatDeskFrom, chatDeskTo: rec.rules.chatDeskTo ?? DEFAULT_CHAT_RULES.chatDeskTo };
  return {
    rules,
    saved: rec.saved,
    updatedBy: rec.updatedBy,
    updatedAt: rec.updatedAt,
    can: { edit },
    readOnlyReason: edit ? null : (lockReason ?? (x.acc.kind === 'trust' ? 'Only the Principal can change these settings.' : 'Only the Principal can change these settings.')),
    preview: rulesPreview(rules),
  };
}

export function creditsDto(x: CirX): CreditsDto {
  const rec = creditsRecOf(x.db, x.school.id);
  return {
    balance: rec.balance,
    granted: rec.granted,
    periodStart: rec.periodStart,
    periodEnd: rec.periodEnd,
    warnAt: rec.warnAt,
    low: isLowBalance(rec.balance, rec.warnAt),
    ledger: [...rec.ledger].reverse().slice(0, 50),
  };
}

export function homeDto(x: CirX): CommunicationHomeDto {
  const { db, school, acc, person, today, now } = x;
  const mobiles = seesMobiles(acc);
  const decidable = db.circulars.filter((c) => {
    if (c.schoolId !== school.id || c.status !== 'awaiting') return false;
    const req = openRequestOf(db, 'circular', c.id);
    return !!req && deciderCheck(db, person, req, today).ok;
  }).length;
  const recent = db.circulars.filter((c) => c.schoolId === school.id && c.status === 'sent' && !isStaffNotice(c) && c.familyIds.length > 0 && now - (c.sentAt ?? 0) <= 30 * 24 * HOUR);
  const mean = meanPercent(recent.map((c) => readPercent(readCountOf(db, c), c.familyIds.length) ?? 0));
  const notices = acc.staffId ? noticesDto(x).unread : 0;
  return {
    waitingForApproval: decidable,
    unreadPercent: acc.role === 'principal' && mean !== null ? 100 - mean : null,
    couldNotDeliver: mobiles ? undeliveredDto(x, undefined).total : 0,
    myAwaiting: db.circulars.filter((c) => c.schoolId === school.id && c.status === 'awaiting' && c.senderPersonId === person.id).length,
    unreadNotices: notices,
    credits: canSeeCredits(acc) ? creditsRecOf(db, school.id).balance : null,
  };
}

const classChoice = (db: MockDb, id: string): AudienceChoiceDto | undefined => {
  const c = db.classes.find((v) => v.id === id);
  return c ? { id: c.id, label: CLASS_LABELS[c.key], hint: null } : undefined;
};

export function audienceOptionsDto(x: CirX): AudienceOptionsDto {
  const { db, school, acc } = x;
  const rules = rulesRecordOf(db, school.id).rules;
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const classes = db.classes.filter((c) => c.schoolId === school.id && c.yearId === year?.id).sort((a, b) => classIndex(a.key) - classIndex(b.key));
  const divisions = db.divisions.filter((d) => d.schoolId === school.id && d.yearId === year?.id);
  const classOk = (id: string): boolean => audienceReason(db, acc, rules, 'class', [id]) === null;
  const divOk = (id: string): boolean => audienceReason(db, acc, rules, 'division', [id]) === null;
  const classList = classes.filter((c) => classOk(c.id)).map((c) => classChoice(db, c.id) as AudienceChoiceDto);
  const divList: AudienceChoiceDto[] = divisions
    .filter((d) => divOk(d.id))
    .sort((a, b) => classIndex(db.classes.find((c) => c.id === a.classId)?.key ?? '1') - classIndex(db.classes.find((c) => c.id === b.classId)?.key ?? '1') || a.name.localeCompare(b.name))
    .map((d) => ({ id: d.id, label: divisionLabelOf(db, d.id) ?? d.name, hint: classChoice(db, d.classId)?.label ?? null }));
  const types: AudienceType[] = [];
  if (audienceReason(db, acc, rules, 'school', []) === null) types.push('school');
  if (classList.length > 0) types.push('class');
  if (divList.length > 0) types.push('division');
  if (audienceReason(db, acc, rules, 'staff', []) === null) types.push('staff');
  const approval = needsApproval(acc, rules);
  // the composer line is for the teacher's own class; the approver of the chosen division is found again when it is sent
  const asked = acc.ownDivisions.size > 0 ? [...acc.ownDivisions.keys()] : [...acc.teachDivisions];
  const ap = approval ? approversFor(db, school, rules.approver, asked, acc.personId, x.today) : null;
  return {
    types,
    classes: classList,
    divisions: divList,
    scopeLine: acc.scope ? `Your scope: ${scopeLabel(acc.scope)}` : null,
    kinds: kindsOf(acc),
    canEmergency: canMarkEmergency(acc, rules),
    needsApproval: approval,
    approverText: ap ? ap.text : null,
    ...(approval ? { approverByDivision: Object.fromEntries(divList.map((d) => [d.id, approversFor(db, school, rules.approver, [d.id], acc.personId, x.today).text])) } : {}),
    limits: { attachments: rules.maxAttachments, fileMb: rules.maxFileMb, titleMax: TITLE_MAX, bodyMax: BODY_MAX },
    channelsDefault: ['app', 'whatsapp'],
  };
}

export function audienceCountDto(x: CirX, type: AudienceType, ids: string[], channels: CircularChannel[]): AudienceCountDto {
  const year = x.db.academicYears.find((y) => y.schoolId === x.school.id && y.status === 'current');
  const aud = resolveAudience(x.db, x.school, year?.id ?? '', { type, ids });
  const balance = creditsRecOf(x.db, x.school.id).balance;
  const estimate = type === 'staff' ? 0 : estimateCredits(aud.guardians.length, channels);
  return { families: aud.familyIds.length, guardians: aud.guardians.length, staff: aud.staffIds.length, withEmail: aud.withEmail, unreachable: aud.unreachable, estimate, balance, creditWarning: creditWarning(estimate, balance) };
}

/* ---------- parent, student and public pages (a9 to a12) ---------- */

const preview = (body: string): string => (body.length > PREVIEW ? body.slice(0, PREVIEW) : body);
const senderLabelOf = (c: CircularRecord): string => `${c.senderName}, ${c.senderRole}`;

/** Children (of this parent) the circular is for: the audience matches their class or division. */
function forChildren(db: MockDb, c: CircularRecord, children: StudentRecord[]): StudentRecord[] {
  return children.filter((st) => {
    if (!c.familyIds.includes(st.familyId)) return false;
    const e = db.enrolments.find((v) => v.studentId === st.id && v.yearId === c.yearId && (v.status === 'active' || v.status === 'detained'));
    if (!e) return false;
    if (c.audience.type === 'school') return true;
    if (c.audience.type === 'class') return c.audience.ids.includes(e.classId);
    return !!e.divisionId && c.audience.ids.includes(e.divisionId);
  });
}

export const parentCirculars = (db: MockDb, school: SchoolRecord, children: StudentRecord[]): CircularRecord[] => {
  const fams = new Set(children.map((s) => s.familyId));
  return db.circulars
    .filter((c) => c.schoolId === school.id && isOut(c) && !isStaffNotice(c) && c.familyIds.some((f) => fams.has(f)))
    .sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0) || b.seq - a.seq);
};

function parentRow(db: MockDb, c: CircularRecord, children: StudentRecord[], readSet: Set<string>): ParentCircularRowDto {
  const mine = children.filter((s) => c.familyIds.includes(s.familyId));
  return {
    id: c.id,
    number: c.number,
    at: c.sentAt ?? c.createdAt,
    title: c.title,
    kind: c.kind,
    emergency: c.emergency,
    tag: TAGS[c.status] ?? null,
    unread: c.status === 'sent' && !mine.some((s) => readSet.has(s.familyId)),
    preview: preview(c.body),
    senderLabel: senderLabelOf(c),
    forLabel: c.audience.type === 'school' ? '' : forChildren(db, c, children).map((s) => s.firstName).join(', '),
    ...(c.form ? { answerState: answerStateOf(db, c, children) as NonNullable<ReturnType<typeof answerStateOf>>, closesOn: c.form.closesOn } : {}),
  };
}

export function parentListDto(db: MockDb, school: SchoolRecord, children: StudentRecord[]): ParentCircularListDto {
  const items = parentCirculars(db, school, children).map((c) => parentRow(db, c, children, readFamilySet(db, c.id)));
  const awaiting = items.filter((i) => i.answerState === 'needed' || i.answerState === 'partly').length;
  return { items, unread: items.filter((i) => i.unread).length, awaitingAnswer: awaiting };
}

export function parentDto(db: MockDb, c: CircularRecord, children: StudentRecord[]): ParentCircularDto {
  const corrects = c.correctsId ? db.circulars.find((v) => v.id === c.correctsId) : undefined;
  const corrected = db.circulars.find((v) => v.correctsId === c.id && v.status === 'sent');
  return {
    ...parentRow(db, c, children, readFamilySet(db, c.id)),
    body: c.body,
    attachments: c.attachments,
    corrects: corrects && corrects.status !== 'cancelled' ? { id: corrects.id, title: corrects.title } : null,
    correctedBy: corrected ? { id: corrected.id, title: corrected.title } : null,
    withdrawnReason: c.withdrawnReason ?? null,
    calendarEntry: calendarLinkOfCircular(db, c, true),
  };
}

/** The class number (1 to 12) of a student, or 0 below Class 1. */
export function classNumberOf(db: MockDb, student: StudentRecord, yearId: string): number {
  const e = db.enrolments.find((v) => v.studentId === student.id && v.yearId === yearId && (v.status === 'active' || v.status === 'detained'));
  const key = e ? db.classes.find((c) => c.id === e.classId)?.key : undefined;
  const n = key ? Number(key) : 0;
  return Number.isFinite(n) ? n : 0;
}

const studentRowOf = (c: CircularRecord): StudentNoticeRowDto => ({ id: c.id, number: c.number, at: c.sentAt ?? c.createdAt, title: c.title, preview: preview(c.body), emergency: c.emergency, tag: TAGS[c.status] ?? null });

export function studentCirculars(db: MockDb, school: SchoolRecord, student: StudentRecord): CircularRecord[] {
  return db.circulars
    .filter((c) => c.schoolId === school.id && isOut(c) && !isStaffNotice(c) && forChildren(db, c, [student]).length > 0)
    .sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0) || b.seq - a.seq);
}

export function studentListDto(db: MockDb, school: SchoolRecord, student: StudentRecord): StudentNoticesDto {
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const from = rulesRecordOf(db, school.id).rules.studentFromClass;
  if (classNumberOf(db, student, year?.id ?? '') < from) return { items: [], offered: false, reason: `School notices are shown to students from Class ${from}.` };
  return { items: studentCirculars(db, school, student).map(studentRowOf), offered: true, reason: null };
}

export function studentDto(c: CircularRecord): StudentNoticeDto {
  return { ...studentRowOf(c), body: c.body, attachments: c.attachments, senderLabel: senderLabelOf(c), note: c.kind === 'circular' ? null : 'Your parent answers this in the parent app.' };
}

export function publicDto(db: MockDb, c: CircularRecord): PublicCircularDto {
  const school = db.schools.find((s) => s.id === c.schoolId);
  return {
    schoolName: school?.name ?? '',
    title: c.title,
    body: c.body,
    at: c.sentAt ?? c.createdAt,
    emergency: c.emergency,
    tag: TAGS[c.status] ?? null,
    appNote: c.kind !== 'circular' ? 'Open the app to read the attachment and answer.' : c.attachments.length > 0 ? 'Open the app to read the attachment.' : null,
  };
}

export type { CirAccess };
