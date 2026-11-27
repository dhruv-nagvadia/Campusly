import type {
  AddEnquiryResultDto,
  ClassChoiceDto,
  EnquiryBoardDto,
  EnquiryCardDto,
  EnquiryChangeDto,
  EnquiryDetailDto,
  FollowUpGroupDto,
  FollowUpRowDto,
  FollowUpsDto,
  ReassignResultDto,
  ShareLinkDto,
  VisitDto,
  VisitSlotsDto,
} from '@/api/dto/enquiries';
import { ENQUIRY_SOURCES, ENQUIRY_STAGE_LABELS, LINK_TAG_PATTERN, MANUAL_ENQUIRY_STAGES, VISIT_SLOTS, VISIT_STATUS_LABELS, type EnquiryStage } from '@/domain/admissions';
import {
  FOLLOW_UP_PAST,
  FOLLOW_UP_REQUIRED,
  REGISTERED_BY_REGISTRATION,
  SLOT_FULL,
  dueState,
  isClosedEnquiryStage,
  isVisitSlot,
  overdueDays,
  slotLabel,
} from '@/domain/enquiries';
import { CLASS_LABELS, type ClassKey } from '@/domain/school';
import { formatDate } from '@/lib/format';
import { id } from '@/lib/ids';
import { addEnquirySchema, followUpSchema, linkTagSchema, lostSchema, reassignSchema, visitSchema, visitStatusSchema } from '@/lib/validationEnquiries';
import { realDate } from '@/lib/validationStudents';
import {
  admissionAccess,
  admissionReason,
  entryClassKeys,
  parentRegistrationPath,
  publicEnquiryPath,
  requireAdmission,
  settingsOf,
  tomorrow,
  type AdmissionAcc,
  newEnquiry,
} from '../admissionService';
import type { AdmissionSettingsRecord, EnquiryRecord, SchoolRecord } from '../db';
import {
  ADMISSION_BASE_URL,
  childNameOf,
  defaultOwner,
  deskPeople,
  duplicateEnquiry,
  hostOptions,
  isOpenEnquiry,
  ownerOptions,
  reportEscalations,
  selfStaff,
  slotBooked,
  staffName,
  visitDayProblem,
  type DeskPerson,
} from '../enquiryService';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent, sendMessage } from '../services';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';
import { schoolLock } from './academicYears';
import './publicEnquiry';

/**
 * Flow 10 (C): enquiries board, add, detail, follow-ups, visits, share link, follow-up reassign.
 * The public enquiry form is in ./publicEnquiry.ts.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C. Shared helpers: ../admissionService.ts, ../enquiryService.ts.
 */

export const NO_ADMISSION_VIEW = 'Your role cannot open admissions.';
const NO_REGISTER = 'Your role cannot register a child. Ask an Admission Counsellor.';
const NO_REASSIGN = 'Only the Administrative Officer and the Principal can move enquiries to another owner.';

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  a: AdmissionAcc;
  st: AdmissionSettingsRecord;
}

export function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return { c, s, a: admissionAccess(c, s), st: settingsOf(c.db, s) };
}

export function needView(x: Ctx): void {
  if (!x.a.view) throw forbidden('NOT_ALLOWED', NO_ADMISSION_VIEW);
}

const classLabel = (k: ClassKey | undefined | null): string | null => (k ? CLASS_LABELS[k] : null);

const classChoices = (s: SchoolRecord): ClassChoiceDto[] => entryClassKeys(s).map((key) => ({ key, label: CLASS_LABELS[key] }));

/** Counsellors may pick the owner of a new enquiry; a Receptionist is always the owner (screen 2, locked field). */
const canChooseOwner = (x: Ctx): boolean => x.a.reassign || (x.c.kind === 'school' && x.c.assignment.roleKey === 'counsellor');

/* ---------- DTO builders ---------- */

function toCard(x: Ctx, e: EnquiryRecord): EnquiryCardDto {
  const today = x.c.today;
  const open = isOpenEnquiry(e);
  const next = open ? (e.nextFollowUp ?? null) : null;
  return {
    id: e.id,
    number: e.number,
    childName: childNameOf(e),
    classKey: e.classKey ?? null,
    classLabel: classLabel(e.classKey),
    parentName: e.parentName,
    mobile: e.mobile,
    source: e.source,
    channel: e.channel,
    stage: e.stage,
    ownerStaffId: e.ownerStaffId,
    ownerName: staffName(x.c.db, e.ownerStaffId),
    nextFollowUp: next,
    due: dueState(next, today),
    overdueDays: overdueDays(next, today),
  };
}

function visitDto(x: Ctx, v: EnquiryRecord['visits'][number]): VisitDto {
  return { id: v.id, date: v.date, slot: v.slot, hostStaffId: v.hostStaffId, hostName: staffName(x.c.db, v.hostStaffId), status: v.status, note: v.note ?? null, bookedBy: v.bookedBy, bookedAt: v.bookedAt };
}

function toDetail(x: Ctx, e: EnquiryRecord): EnquiryDetailDto {
  const { c, s, a, st } = x;
  const card = toCard(x, e);
  const app = e.applicationId ? c.db.applications.find((p) => p.id === e.applicationId) : undefined;
  const reason = admissionReason(c, s, a.enquiry);
  const lock = schoolLock(c, s);
  const closed = isClosedEnquiryStage(e.stage);
  return {
    id: e.id,
    schoolId: s.id,
    schoolName: s.name,
    number: e.number,
    firstName: e.firstName,
    lastName: e.lastName,
    childName: card.childName,
    gender: e.gender ?? null,
    dob: e.dob ?? null,
    classKey: card.classKey,
    classLabel: card.classLabel,
    parentName: e.parentName,
    mobile: e.mobile,
    channel: e.channel,
    source: e.source,
    referredBy: e.referredBy ?? null,
    note: e.note ?? null,
    linkTag: e.linkTag ?? null,
    consent: !!e.consent,
    stage: e.stage,
    ownerStaffId: e.ownerStaffId,
    ownerName: card.ownerName,
    nextFollowUp: card.nextFollowUp,
    due: card.due,
    overdueDays: card.overdueDays,
    lostReason: e.lostReason ?? null,
    lostNote: e.lostNote ?? null,
    application: app ? { id: app.id, number: app.number, path: `/schools/${s.id}/admissions/applications/${app.id}` } : null,
    registerPath: closed ? null : `/schools/${s.id}/admissions/register?enquiry=${e.id}`,
    followUps: [...e.followUps]
      .sort((p, q) => q.at - p.at)
      .map((f) => ({ id: f.id, at: f.at, by: f.by, note: f.note, stageTo: f.stageTo ?? null, nextFollowUp: f.nextFollowUp ?? null })),
    visits: [...e.visits].sort((p, q) => (q.date + q.slot).localeCompare(p.date + p.slot)).map((v) => visitDto(x, v)),
    createdAt: e.createdAt,
    createdBy: e.createdBy,
    today: c.today,
    slotLimit: st.visitSlotLimit,
    owners: ownerOptions(c.db, s.id),
    hosts: hostOptions(c.db, s.id),
    can: { edit: reason === null && !closed, register: a.register && !lock, reassign: a.reassign && !lock && !closed },
    registerReason: lock ? lock.message : a.register ? null : NO_REGISTER,
    readOnlyReason: reason,
  };
}

function findEnquiry(x: Ctx, enquiryId: string | undefined): EnquiryRecord {
  const e = x.c.db.enquiries.find((q) => q.id === enquiryId && q.schoolId === x.s.id);
  if (!e) throw notFound('This enquiry was not found.');
  return e;
}

/** A closed enquiry (Lost or Registered) takes no more notes, visits or stage moves. */
function requireOpenEnquiry(e: EnquiryRecord): void {
  if (!isOpenEnquiry(e)) throw badRequest('ENQUIRY_CLOSED', e.stage === 'lost' ? 'This enquiry is marked Lost. Add a new enquiry if the parent comes back.' : 'This child is registered. Continue on the application.');
}

/** Next follow-up rules (BR-14-03): set, and not in the past. Throws a field error. */
function checkNextFollowUp(value: string | undefined, today: string): string {
  if (!value) throw fieldError('nextFollowUp', FOLLOW_UP_REQUIRED);
  if (!realDate(value)) throw fieldError('nextFollowUp', 'Enter a real date');
  if (value < today) throw fieldError('nextFollowUp', FOLLOW_UP_PAST);
  return value;
}

const logEntry = (x: Ctx, text: string, extra: { stageTo?: EnquiryStage; nextFollowUp?: string } = {}): EnquiryRecord['followUps'][number] => ({
  id: id('fu'),
  at: x.c.ctx.now,
  by: x.c.person.name,
  note: text,
  ...extra,
});

/** Keeps an open enquiry's follow-up date valid after a stage change: kept when still in the future, else tomorrow. */
function keepFollowUp(e: EnquiryRecord, today: string): string {
  const next = e.nextFollowUp && e.nextFollowUp >= today ? e.nextFollowUp : tomorrow(today);
  e.nextFollowUp = next;
  return next;
}

/* ---------- board (screen 1) ---------- */

route('GET', '/schools/:id/admissions/enquiries', (ctx) => {
  const x = open(ctx);
  needView(x);
  const { c, s, a, st } = x;
  const today = c.today;
  reportEscalations(c.db, s, st, today);
  const season = c.db.enquiries.filter((e) => e.schoolId === s.id && (e.yearId === st.yearId || e.yearId === null));
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const rows = season.filter((e) => {
    if (ctx.query.classKey && e.classKey !== ctx.query.classKey) return false;
    if (ctx.query.ownerId && e.ownerStaffId !== ctx.query.ownerId) return false;
    if (ctx.query.source && e.source !== ctx.query.source) return false;
    if (ctx.query.due === '1' && !(isOpenEnquiry(e) && e.nextFollowUp && e.nextFollowUp <= today)) return false;
    if (q.length >= 2) {
      const hit = childNameOf(e).toLowerCase().includes(q) || e.parentName.toLowerCase().includes(q) || e.number.toLowerCase().includes(q) || (qDigits.length >= 3 && e.mobile.includes(qDigits));
      if (!hit) return false;
    }
    return true;
  });
  rows.sort((p, r) => (p.nextFollowUp ?? '9999').localeCompare(r.nextFollowUp ?? '9999') || r.createdAt - p.createdAt);

  const stageCounts = Object.fromEntries(Object.keys(ENQUIRY_STAGE_LABELS).map((k) => [k, 0])) as Record<EnquiryStage, number>;
  for (const e of rows) stageCounts[e.stage]++;
  const bySource = new Map<string, number>();
  for (const e of season) bySource.set(e.source, (bySource.get(e.source) ?? 0) + 1);
  const year = c.db.academicYears.find((y) => y.id === st.yearId);
  const self = selfStaff(c, s);
  const dto: EnquiryBoardDto = {
    schoolId: s.id,
    schoolName: s.name,
    year: year ? { id: year.id, name: year.name } : null,
    open: st.open,
    today,
    sources: [...bySource.entries()]
      .sort((p, r) => r[1] - p[1] || p[0].localeCompare(r[0]))
      .slice(0, 4)
      .map(([source, count]) => ({ source, count })),
    stageCounts,
    dueCount: season.filter((e) => isOpenEnquiry(e) && e.nextFollowUp && e.nextFollowUp <= today).length,
    total: season.length,
    items: rows.slice(0, 500).map((e) => toCard(x, e)),
    options: { classes: classChoices(s), owners: ownerOptions(c.db, s.id), sources: [...ENQUIRY_SOURCES] },
    canChooseOwner: canChooseOwner(x),
    selfStaffId: self?.id ?? null,
    can: { add: admissionReason(c, s, a.enquiry) === null, share: admissionReason(c, s, a.shareLink) === null },
    readOnlyReason: admissionReason(c, s, a.enquiry),
  };
  return dto;
});

/* ---------- add (screen 2) ---------- */

route('POST', '/schools/:id/admissions/enquiries', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.enquiry);
  const { c, s, st } = x;
  const body = validate(addEnquirySchema, ctx.body);
  if (body.classKey && !entryClassKeys(s).includes(body.classKey)) throw fieldError('classKey', 'Choose a class this school teaches');
  const dup = duplicateEnquiry(c.db, s.id, body.firstName, body.mobile);
  if (dup) {
    throw new HttpError(409, 'DUPLICATE_ENQUIRY', `An open enquiry for ${childNameOf(dup)} already exists.`, { details: { enquiryId: dup.id, number: dup.number } });
  }
  let owner: DeskPerson | undefined;
  if (canChooseOwner(x) && body.ownerStaffId) {
    owner = deskPeople(c.db, s.id).find((p) => p.staff.id === body.ownerStaffId);
    if (!owner) throw fieldError('ownerStaffId', 'Choose a person from the list');
  } else {
    const self = selfStaff(c, s);
    owner = deskPeople(c.db, s.id).find((p) => p.staff.id === self?.id) ?? defaultOwner(c.db, s.id);
  }
  if (!owner) throw badRequest('NO_OWNER', 'Add an Admission Counsellor in Staff first. An enquiry needs an owner.');
  const next = checkNextFollowUp(body.nextFollowUp, c.today);
  const now = ctx.now;
  const rec = newEnquiry(c.db, s, {
    firstName: body.firstName,
    lastName: body.lastName,
    ...(body.gender ? { gender: body.gender } : {}),
    ...(body.dob ? { dob: body.dob } : {}),
    ...(body.classKey ? { classKey: body.classKey } : {}),
    parentName: body.parentName,
    mobile: body.mobile,
    channel: body.channel,
    source: body.source,
    ...(body.source === 'Parent referral' && body.referredBy ? { referredBy: body.referredBy.trim() } : {}),
    ...(body.note ? { note: body.note } : {}),
    stage: 'new',
    ownerStaffId: owner.staff.id,
    nextFollowUp: next,
    createdBy: c.person.name,
    createdAt: now,
    today: c.today,
  });
  rec.followUps.push({ id: id('fu'), at: now, by: c.person.name, note: body.note || 'Enquiry added.', nextFollowUp: next });
  const link = `${ADMISSION_BASE_URL}${publicEnquiryPath(s)}`;
  const text = `Thank you for your interest in ${s.name}. Our prospectus and admission details: ${link}`;
  sendMessage('whatsapp', rec.mobile, text);
  sendMessage('sms', rec.mobile, text);
  logEvent('enquiry_added', `${rec.number} ${childNameOf(rec)} at ${s.name} by ${c.person.name}`, c.person.id);
  if (!st.open) logEvent('enquiry_added_while_closed', `${rec.number} added at the desk while admissions are closed at ${s.name}`, c.person.id);
  const dto: AddEnquiryResultDto = { enquiryId: rec.id, number: rec.number, message: 'Enquiry added. Prospectus link sent to the parent on WhatsApp.' };
  return dto;
});

/* ---------- detail (screen 3) ---------- */

route('GET', '/schools/:id/admissions/enquiries/:eid', (ctx) => {
  const x = open(ctx);
  needView(x);
  return toDetail(x, findEnquiry(x, ctx.params.eid));
});

route('POST', '/schools/:id/admissions/enquiries/:eid/follow-ups', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.enquiry);
  const e = findEnquiry(x, ctx.params.eid);
  requireOpenEnquiry(e);
  const body = validate(followUpSchema, ctx.body);
  let stageTo: EnquiryStage | undefined;
  if (body.stage && body.stage !== e.stage) {
    if (body.stage === 'registered') throw fieldError('stage', REGISTERED_BY_REGISTRATION);
    if (body.stage === 'lost') throw fieldError('stage', 'Use Mark lost and give a reason');
    if (!(MANUAL_ENQUIRY_STAGES as readonly string[]).includes(body.stage)) throw fieldError('stage', 'Choose a stage from the list');
    stageTo = body.stage as EnquiryStage;
  }
  const next = checkNextFollowUp(body.nextFollowUp, x.c.today);
  e.followUps.push(logEntry(x, body.note, { ...(stageTo ? { stageTo } : {}), nextFollowUp: next }));
  if (stageTo) e.stage = stageTo;
  e.nextFollowUp = next;
  logEvent('enquiry_follow_up', `${e.number} ${stageTo ? `moved to ${ENQUIRY_STAGE_LABELS[stageTo]}` : 'note added'} by ${x.c.person.name}`, x.c.person.id);
  const dto: EnquiryChangeDto = { enquiry: toDetail(x, e), message: 'Follow-up saved' };
  return dto;
});

route('POST', '/schools/:id/admissions/enquiries/:eid/lost', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.enquiry);
  const e = findEnquiry(x, ctx.params.eid);
  requireOpenEnquiry(e);
  const body = validate(lostSchema, ctx.body);
  e.stage = 'lost';
  e.lostReason = body.reason;
  if (body.note) e.lostNote = body.note;
  delete e.nextFollowUp;
  for (const v of e.visits) if (v.status === 'booked') v.status = 'cancelled';
  e.followUps.push(logEntry(x, `Marked lost: ${body.reason}${body.note ? `. ${body.note}` : ''}`, { stageTo: 'lost' }));
  logEvent('enquiry_lost', `${e.number} marked lost (${body.reason}) by ${x.c.person.name}`, x.c.person.id);
  const dto: EnquiryChangeDto = { enquiry: toDetail(x, e), message: 'Enquiry marked as lost' };
  return dto;
});

/** Send the parent the online registration link (QD1): WhatsApp and SMS, and a line in the follow-up log. */
route('POST', '/schools/:id/admissions/enquiries/:eid/registration-link', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.register);
  const e = findEnquiry(x, ctx.params.eid);
  requireOpenEnquiry(e);
  const link = `${ADMISSION_BASE_URL}${parentRegistrationPath(e.id)}`;
  const text = `Register ${childNameOf(e)} for admission at ${x.s.name} online: ${link}`;
  sendMessage('whatsapp', e.mobile, text);
  sendMessage('sms', e.mobile, text);
  e.followUps.push(logEntry(x, 'Online registration link sent to the parent on WhatsApp and SMS.', {}));
  logEvent('enquiry_registration_link', `${e.number} registration link sent by ${x.c.person.name}`, x.c.person.id);
  const dto: EnquiryChangeDto = { enquiry: toDetail(x, e), message: 'Registration link sent to the parent' };
  return dto;
});

/* ---------- campus visits (screen 4) ---------- */

route('GET', '/schools/:id/admissions/visit-slots', (ctx) => {
  const x = open(ctx);
  needView(x);
  const date = ctx.query.date ?? '';
  if (!realDate(date)) throw fieldError('date', 'Enter a real date');
  const reason = visitDayProblem(x.c.db, x.s, x.st, date);
  const limit = x.st.visitSlotLimit;
  const dto: VisitSlotsDto = {
    date,
    working: reason === null,
    reason,
    limit,
    slots: VISIT_SLOTS.map((slot) => {
      const booked = slotBooked(x.c.db, x.s.id, date, slot);
      return { slot, label: slotLabel(slot), booked, left: Math.max(0, limit - booked), full: booked >= limit };
    }),
  };
  return dto;
});

route('POST', '/schools/:id/admissions/enquiries/:eid/visits', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.enquiry);
  const { c, s, st } = x;
  const e = findEnquiry(x, ctx.params.eid);
  requireOpenEnquiry(e);
  const body = validate(visitSchema, ctx.body);
  if (!isVisitSlot(body.slot)) throw fieldError('slot', 'Choose a time slot');
  const problem = visitDayProblem(c.db, s, st, body.date);
  if (problem) throw fieldError('date', problem, 'NOT_A_WORKING_DAY');
  const host = hostOptions(c.db, s.id).find((h) => h.staffId === body.hostStaffId);
  if (!host) throw fieldError('hostStaffId', 'Choose a person from the list');
  const already = e.visits.find((v) => v.status === 'booked');
  if (already) throw badRequest('VISIT_EXISTS', `A visit is already booked for ${formatDate(already.date)} at ${slotLabel(already.slot)}. Cancel it first.`);
  const booked = slotBooked(c.db, s.id, body.date, body.slot);
  if (booked >= st.visitSlotLimit && !body.confirmOverLimit) {
    throw new HttpError(409, 'SLOT_FULL', SLOT_FULL(booked, st.visitSlotLimit), { details: { booked, limit: st.visitSlotLimit } });
  }
  const when = `${formatDate(body.date)} at ${slotLabel(body.slot)}`;
  e.visits.push({ id: id('vis'), date: body.date, slot: body.slot, hostStaffId: host.staffId, status: 'booked', ...(body.note ? { note: body.note } : {}), bookedBy: c.person.name, bookedAt: ctx.now });
  e.stage = 'visit_scheduled';
  const next = e.nextFollowUp && e.nextFollowUp >= c.today && e.nextFollowUp <= body.date ? e.nextFollowUp : body.date;
  e.nextFollowUp = next;
  e.followUps.push(logEntry(x, `Campus visit booked for ${when}, host ${host.name}${booked >= st.visitSlotLimit ? ' (over the slot limit)' : ''}.`, { stageTo: 'visit_scheduled', nextFollowUp: next }));
  const text = `Your campus visit to ${s.name} is booked for ${when}. ${host.name} will receive you. Please bring the child's birth certificate.`;
  sendMessage('whatsapp', e.mobile, text);
  sendMessage('sms', e.mobile, text);
  logEvent('enquiry_visit_booked', `${e.number} visit ${body.date} ${body.slot} at ${s.name} by ${c.person.name}`, c.person.id);
  const dto: EnquiryChangeDto = { enquiry: toDetail(x, e), message: `Visit booked for ${formatDate(body.date)} at ${slotLabel(body.slot)}.` };
  return dto;
});

route('PATCH', '/schools/:id/admissions/enquiries/:eid/visits/:vid', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, x.a.enquiry);
  const e = findEnquiry(x, ctx.params.eid);
  const v = e.visits.find((q) => q.id === ctx.params.vid);
  if (!v) throw notFound('This visit was not found.');
  if (v.status !== 'booked') throw badRequest('VISIT_DONE', `This visit is already marked ${VISIT_STATUS_LABELS[v.status]}.`);
  const body = validate(visitStatusSchema, ctx.body);
  v.status = body.status;
  const today = x.c.today;
  let message: string;
  if (body.status === 'visited') {
    if (isOpenEnquiry(e)) {
      e.stage = 'visited';
      const next = keepFollowUp(e, today);
      e.followUps.push(logEntry(x, `Visited the campus on ${formatDate(v.date)}.`, { stageTo: 'visited', nextFollowUp: next }));
    }
    message = 'Visit marked as done';
  } else {
    if (isOpenEnquiry(e) && e.stage === 'visit_scheduled' && !e.visits.some((q) => q.status === 'booked')) {
      e.stage = 'contacted';
      const next = keepFollowUp(e, today);
      e.followUps.push(logEntry(x, body.status === 'no_show' ? `Did not come for the visit on ${formatDate(v.date)}.` : `Visit on ${formatDate(v.date)} cancelled.`, { stageTo: 'contacted', nextFollowUp: next }));
    }
    message = body.status === 'no_show' ? 'Visit marked as no show' : 'Visit cancelled';
  }
  logEvent('enquiry_visit_updated', `${e.number} visit ${v.date} ${VISIT_STATUS_LABELS[v.status]} by ${x.c.person.name}`, x.c.person.id);
  const dto: EnquiryChangeDto = { enquiry: toDetail(x, e), message };
  return dto;
});

/* ---------- follow-ups (screen 6) ---------- */

route('GET', '/schools/:id/admissions/follow-ups', (ctx) => {
  const x = open(ctx);
  needView(x);
  const { c, s, a, st } = x;
  const today = c.today;
  reportEscalations(c.db, s, st, today);
  const self = selfStaff(c, s);
  // Principal and Administrative Officer see every owner; a person who works the desk sees their own; view-only roles see all, read only.
  const scope: 'all' | 'own' = a.allOwners || !a.enquiry ? 'all' : 'own';
  const due = c.db.enquiries.filter((e) => e.schoolId === s.id && isOpenEnquiry(e) && e.nextFollowUp && e.nextFollowUp <= today && (scope === 'all' || e.ownerStaffId === self?.id));
  due.sort((p, q) => (p.nextFollowUp ?? '').localeCompare(q.nextFollowUp ?? '') || p.createdAt - q.createdAt);
  const groups = new Map<string, FollowUpGroupDto>();
  for (const e of due) {
    const g = groups.get(e.ownerStaffId) ?? { ownerStaffId: e.ownerStaffId, ownerName: staffName(c.db, e.ownerStaffId), items: [] };
    const next = e.nextFollowUp as string;
    const row: FollowUpRowDto = {
      id: e.id,
      number: e.number,
      childName: childNameOf(e),
      classLabel: classLabel(e.classKey),
      parentName: e.parentName,
      mobile: e.mobile,
      stage: e.stage,
      nextFollowUp: next,
      due: dueState(next, today),
      overdueDays: overdueDays(next, today),
    };
    g.items.push(row);
    groups.set(e.ownerStaffId, g);
  }
  const reassignReason = admissionReason(c, s, a.reassign) ?? null;
  const dto: FollowUpsDto = {
    schoolId: s.id,
    schoolName: s.name,
    today,
    scope,
    counts: {
      dueToday: due.filter((e) => e.nextFollowUp === today).length,
      overdue: due.filter((e) => (e.nextFollowUp ?? today) < today).length,
      overdueMore: due.filter((e) => overdueDays(e.nextFollowUp, today) > st.escalationDays).length,
    },
    escalationDays: st.escalationDays,
    groups: [...groups.values()].sort((p, q) => p.ownerName.localeCompare(q.ownerName)),
    owners: ownerOptions(c.db, s.id),
    can: { reassign: reassignReason === null },
    reassignReason: reassignReason === null ? null : a.reassign ? reassignReason : NO_REASSIGN,
    readOnlyReason: admissionReason(c, s, a.enquiry),
  };
  return dto;
});

route('POST', '/schools/:id/admissions/follow-ups/reassign', (ctx) => {
  const x = open(ctx);
  requireAdmission(x.c, x.s, true);
  if (!x.a.reassign) throw forbidden('NOT_ALLOWED', NO_REASSIGN);
  const { c, s } = x;
  const body = validate(reassignSchema, ctx.body);
  const owner = deskPeople(c.db, s.id).find((p) => p.staff.id === body.ownerStaffId);
  if (!owner) throw fieldError('ownerStaffId', 'Choose a person from the list');
  const found = body.enquiryIds.map((eid) => c.db.enquiries.find((e) => e.id === eid && e.schoolId === s.id));
  if (found.some((e) => !e)) throw notFound('One of the enquiries was not found.');
  const list = found as EnquiryRecord[];
  const closed = list.find((e) => !isOpenEnquiry(e));
  if (closed) throw badRequest('ENQUIRY_CLOSED', `${closed.number} is ${closed.stage === 'lost' ? 'Lost' : 'Registered'} and cannot be moved.`);
  let moved = 0;
  for (const e of list) {
    if (e.ownerStaffId === owner.staff.id) continue;
    const from = staffName(c.db, e.ownerStaffId);
    e.ownerStaffId = owner.staff.id;
    e.followUps.push({ id: id('fu'), at: ctx.now, by: c.person.name, note: `Moved from ${from} to ${owner.name}.` });
    moved++;
  }
  if (moved > 0) logEvent('enquiry_reassigned', `${moved} ${moved === 1 ? 'enquiry' : 'enquiries'} assigned to ${owner.name} at ${s.name} by ${c.person.name}. Notice to ${owner.name}.`, owner.personId);
  const dto: ReassignResultDto = { moved, message: `${moved} ${moved === 1 ? 'enquiry' : 'enquiries'} assigned to ${owner.name}.` };
  return dto;
});

/* ---------- share link and QR (screen 5) ---------- */

route('GET', '/schools/:id/admissions/share-link', (ctx) => {
  const x = open(ctx);
  needView(x);
  const tag = (ctx.query.tag ?? '').trim();
  const check = linkTagSchema.safeParse(tag);
  if (!check.success || (tag !== '' && !LINK_TAG_PATTERN.test(tag))) throw fieldError('tag', check.success ? 'Use letters, digits and dashes only' : (check.error.issues[0]?.message ?? 'Use letters, digits and dashes only'));
  const dto: ShareLinkDto = {
    schoolName: x.s.name,
    schoolCode: x.s.code,
    path: publicEnquiryPath(x.s, tag || undefined),
    tag: tag || null,
    open: x.st.open,
    can: { share: x.a.shareLink },
    readOnlyReason: x.a.shareLink ? null : 'Only the Administrative Officer and the Principal can share the enquiry link.',
  };
  return dto;
});
