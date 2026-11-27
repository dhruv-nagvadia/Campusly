import type {
  AgreementDto,
  ChecklistDto,
  ChecklistStepDto,
  DocumentDto,
  DocumentsDto,
  DocumentVersionDto,
  HomeDto,
  MakeOwnerChallenge,
  MemberDto,
  MembersDto,
  TrialDto,
  TrustProfileDto,
} from '@/api/dto/trust';
import { capabilitiesFor, MAX_OWNERS, type AccessLevel, type Capabilities, type GovernanceRole } from '@/domain/access';
import {
  checkDocumentFile,
  documentTypeByKey,
  documentTypesFor,
  groupOf,
  isUploaded,
  type DocumentType,
  type RegisteredAs,
} from '@/domain/documents';
import { maskMobile } from '@/lib/format';
import { id, numericCode } from '@/lib/ids';
import { editMemberSchema, inviteMemberSchema, trustProfileSchema, uploadDocumentSchema } from '@/lib/validation';
import {
  getDb,
  type AssignmentRecord,
  type ChallengeRecord,
  type DocumentRecord,
  type MockDb,
  type OrgRecord,
  type PersonRecord,
} from '../db';
import { schoolBilling } from '../billingService';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { requireSession, route, type RequestCtx } from '../server';
import {
  assertNotBlocked,
  assignmentActive,
  findPersonByEmail,
  findPersonByMobile,
  hitHourlyLimit,
  logEvent,
  MAX_OTP_PER_HOUR,
  OTP_RESEND_MS,
  OTP_VALID_MS,
  checkOtp,
  refreshOtp,
  sendMessage,
} from '../services';
import { validate } from './auth';

/**
 * Flow 3: Trust profile, documents, agreement, members, checklist and Trust home.
 * Every route works on the organization of the caller's active Trust workspace.
 * Contract: docs/flows/3-owner-first-run/0-requirements.md section 12.
 */

const DAY = 86_400_000;
const INVITE_VALID_MS = 7 * DAY;
const INVITE_BASE_URL = 'https://app.campusly.example/invite/';

/* ---------- who is calling ---------- */

interface TrustCtx {
  ctx: RequestCtx;
  person: PersonRecord;
  assignment: AssignmentRecord;
  org: OrgRecord;
  level: string;
  caps: Capabilities;
  db: MockDb;
}

type Need = 'read' | 'setup' | 'members' | 'owner';

function requireTrust(ctx: RequestCtx, need: Need = 'read'): TrustCtx {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const assignment = db.assignments.find((a) => a.id === session.activeWorkspaceId);
  const org = assignment?.orgId ? db.orgs.find((o) => o.id === assignment.orgId) : undefined;
  if (!assignment || !org || assignment.kind !== 'trust') {
    throw forbidden('NOT_TRUSTEE', 'Open a Trust workspace to do this.');
  }
  const level = assignment.level ?? 'View only';
  const caps = capabilitiesFor(level);
  if (need !== 'read') {
    const allowed = need === 'setup' ? caps.editSetup : need === 'members' ? caps.manageMembers : caps.ownerActions;
    if (!allowed) {
      throw forbidden(need === 'owner' ? 'OWNER_ONLY' : 'READ_ONLY', need === 'owner' ? 'Only an Owner can do this.' : 'You have view-only access. You cannot change anything here.');
    }
  }
  return { ctx, person, assignment, org, level, caps, db };
}

const today = (now: number) => new Date(now).toISOString().slice(0, 10);
const yesterday = (now: number) => new Date(now - DAY).toISOString().slice(0, 10);

/* ---------- profile ---------- */

const REQUIRED_LABELS: [keyof ReturnType<typeof profileFields>, string][] = [
  ['registeredAs', 'Registered as'],
  ['legalName', 'Trust legal name'],
  ['registrationNo', 'Registration number'],
  ['pan', 'PAN'],
  ['address', 'Address'],
  ['city', 'City'],
  ['pin', 'PIN code'],
  ['state', 'State'],
];

function profileFields(org: OrgRecord) {
  const p = org.profile ?? {};
  return {
    registeredAs: (p.registeredAs ?? null) as RegisteredAs | null,
    legalName: org.name,
    registrationNo: p.registrationNo ?? '',
    registrationDate: p.registrationDate ?? '',
    pan: org.pan ?? '',
    twelveAB: p.twelveAB ?? '',
    eightyG: p.eightyG ?? '',
    gstRegistered: p.gstRegistered ?? null,
    gstin: p.gstin ?? '',
    address: p.address ?? '',
    city: org.city ?? '',
    district: p.district ?? '',
    pin: p.pin ?? '',
    state: p.state ?? '',
    officialEmail: p.officialEmail ?? '',
    phone: p.phone ?? '',
    website: p.website ?? '',
    logoName: p.logoName ?? '',
    language: p.language ?? ('en' as const),
    timezone: p.timezone ?? ('Asia/Kolkata' as const),
  };
}

function profileDto(org: OrgRecord): TrustProfileDto {
  const f = profileFields(org);
  const missing = REQUIRED_LABELS.filter(([key]) => !f[key]).map(([, label]) => label);
  if (f.gstRegistered === null) missing.push('GST registration');
  else if (f.gstRegistered && !f.gstin) missing.push('GSTIN');
  const mismatch = f.gstRegistered && f.gstin.length === 15 && f.pan && f.gstin.slice(2, 12).toUpperCase() !== f.pan;
  return { ...f, financialYear: 'April to March', missing, gstinWarning: mismatch ? 'GSTIN does not match your PAN' : null };
}

route('GET', '/trust/profile', (ctx) => profileDto(requireTrust(ctx).org));

route('PUT', '/trust/profile', (ctx) => {
  const { org, person } = requireTrust(ctx, 'setup');
  const data = validate(trustProfileSchema, ctx.body);
  if (org.pan && org.pan !== data.pan) logEvent('trust_pan_changed', `${org.pan} to ${data.pan}`, person.id);
  if (org.profile?.registeredAs && org.profile.registeredAs !== data.registeredAs) {
    logEvent('trust_type_changed', `${org.profile.registeredAs} to ${data.registeredAs}`, person.id);
  }
  org.name = data.legalName;
  org.city = data.city;
  org.pan = data.pan;
  org.profile = {
    registeredAs: data.registeredAs,
    registrationNo: data.registrationNo,
    registrationDate: data.registrationDate,
    twelveAB: data.twelveAB,
    eightyG: data.eightyG,
    gstRegistered: data.gstRegistered,
    gstin: data.gstRegistered ? data.gstin.toUpperCase() : '',
    address: data.address,
    district: data.district,
    pin: data.pin,
    state: data.state,
    officialEmail: data.officialEmail,
    phone: data.phone,
    website: data.website,
    logoName: data.logoName,
    language: data.language,
    timezone: data.timezone,
  };
  logEvent('trust_profile_saved', org.name, person.id);
  return profileDto(org);
});

/* ---------- documents ---------- */

function documentDto(type: DocumentType, rec: DocumentRecord | undefined, applies: boolean): DocumentDto {
  const current = rec?.versions[rec.versions.length - 1];
  return {
    typeKey: type.key,
    label: type.label,
    group: groupOf(type),
    required: type.required,
    neededFor: type.neededFor,
    hint: type.hint,
    applies,
    status: rec?.status ?? 'missing',
    reason: rec?.status === 'needs_new_file' ? rec.reason : undefined,
    fileName: current?.fileName,
    size: current?.size,
    uploadedAt: current ? new Date(current.uploadedAt).toISOString() : undefined,
    uploadedBy: current?.uploadedBy,
    versions: rec?.versions.length ?? 0,
  };
}

function documentsDto(db: MockDb, org: OrgRecord): DocumentsDto {
  const registeredAs = org.profile?.registeredAs ?? null;
  const applicable = documentTypesFor(registeredAs);
  const recs = db.documents.filter((d) => d.orgId === org.id);
  const items = applicable.map((t) => documentDto(t, recs.find((r) => r.typeKey === t.key), true));
  for (const rec of recs) {
    if (applicable.some((t) => t.key === rec.typeKey)) continue;
    const type = documentTypeByKey(rec.typeKey);
    if (type) items.push(documentDto(type, rec, false));
  }
  const required = items.filter((i) => i.applies && i.required);
  return {
    registeredAs,
    items,
    requiredTotal: required.length,
    requiredUploaded: required.filter((i) => isUploaded(i.status)).length,
  };
}

route('GET', '/trust/documents', (ctx) => {
  const t = requireTrust(ctx);
  return documentsDto(t.db, t.org);
});

route('POST', '/trust/documents', (ctx) => {
  const { db, org, person } = requireTrust(ctx, 'setup');
  const data = validate(uploadDocumentSchema, ctx.body);
  const type = documentTypeByKey(data.typeKey);
  if (!type) throw notFound('This document is not on the list.');
  if (!documentTypesFor(org.profile?.registeredAs ?? null).some((t) => t.key === type.key)) {
    throw badRequest('DOCUMENT_NOT_NEEDED', 'This document is not needed for your kind of Trust.');
  }
  const fileProblem = checkDocumentFile(data.fileName, data.size);
  if (fileProblem) throw badRequest('FILE_NOT_ALLOWED', fileProblem, { file: fileProblem });
  if (!data.consent) {
    throw badRequest('CONSENT_REQUIRED', 'Tick the box to let the verification team open this file.', {
      consent: 'Tick the box to let the verification team open this file.',
    });
  }
  let rec = db.documents.find((d) => d.orgId === org.id && d.typeKey === type.key);
  if (!rec) {
    rec = { id: id('doc'), orgId: org.id, typeKey: type.key, status: 'in_review', versions: [] };
    db.documents.push(rec);
  }
  rec.status = 'in_review';
  rec.reason = undefined;
  rec.versions.push({ fileName: data.fileName, size: data.size, uploadedAt: ctx.now, uploadedBy: person.name, status: 'in_review' });
  logEvent('document_uploaded', `${type.label}: ${data.fileName}`, person.id);
  return documentDto(type, rec, true);
});

route('GET', '/trust/documents/:typeKey/history', (ctx) => {
  const { db, org } = requireTrust(ctx);
  const rec = db.documents.find((d) => d.orgId === org.id && d.typeKey === ctx.params.typeKey);
  if (!rec) return [] satisfies DocumentVersionDto[];
  return rec.versions
    .map<DocumentVersionDto>((v, i) => ({
      fileName: v.fileName,
      size: v.size,
      uploadedAt: new Date(v.uploadedAt).toISOString(),
      uploadedBy: v.uploadedBy,
      status: i === rec.versions.length - 1 ? rec.status : v.status,
      current: i === rec.versions.length - 1,
    }))
    .reverse();
});

/** A real backend answers with a short-lived signed link. The demo keeps no file contents. */
route('POST', '/trust/documents/:typeKey/open', (ctx) => {
  const { db, org, person } = requireTrust(ctx);
  const rec = db.documents.find((d) => d.orgId === org.id && d.typeKey === ctx.params.typeKey);
  if (!rec) throw notFound('Nothing uploaded yet.');
  logEvent('document_opened', documentTypeByKey(rec.typeKey)?.label ?? rec.typeKey, person.id);
  return { url: null, expiresInSec: 300 };
});

/* ---------- agreement ---------- */

const AGREEMENT_SUMMARY = [
  'We process the data of your students, parents and staff only to run your school software.',
  'You decide what is collected and why. We follow your instructions.',
  'We keep the data safe, tell you quickly if something goes wrong, and delete or return it when you leave.',
];

const AGREEMENT_TEXT = [
  '1. Parties. This agreement is between the Trust named in your profile (the Data Fiduciary) and Campusly (the Data Processor).',
  '2. Purpose. The Processor handles personal data of students, parents, staff and trustees only to provide the school management service.',
  '3. Instructions. The Processor acts only on the written instructions of the Trust, given through the product settings and support requests.',
  '4. Security. The Processor keeps the data encrypted, limits access to staff who need it, and records every access to uploaded documents.',
  '5. Incidents. The Processor tells the Trust without delay when it learns of a breach that affects the Trust’s data.',
  '6. Sub-processors. The Processor may use hosting and messaging partners and keeps a list of them available to the Trust.',
  '7. Ending. When the service ends, the Processor returns the data on request and then deletes it within the period agreed in the plan.',
];

function agreementDto(db: MockDb, org: OrgRecord): AgreementDto {
  const accepted = org.agreement?.version === db.agreement.currentVersion ? org.agreement : undefined;
  return {
    version: db.agreement.currentVersion,
    updatedOn: db.agreement.updatedOn,
    summary: AGREEMENT_SUMMARY,
    text: AGREEMENT_TEXT,
    accepted: !!accepted,
    acceptedBy: accepted?.acceptedBy,
    acceptedAt: accepted ? new Date(accepted.acceptedAt).toISOString() : undefined,
  };
}

route('GET', '/trust/agreement', (ctx) => {
  const t = requireTrust(ctx);
  return agreementDto(t.db, t.org);
});

route('POST', '/trust/agreement/accept', (ctx) => {
  const { db, org, person } = requireTrust(ctx, 'owner');
  const body = ctx.body as { confirm?: boolean };
  if (!body.confirm) throw badRequest('CONFIRM_REQUIRED', 'Tick the box to accept the agreement.', { confirm: 'Tick the box to accept the agreement.' });
  org.agreement = { version: db.agreement.currentVersion, acceptedBy: person.name, acceptedAt: ctx.now };
  logEvent('agreement_accepted', `${org.name}, version ${db.agreement.currentVersion}`, person.id);
  return agreementDto(db, org);
});

/* ---------- members ---------- */

function trustAssignments(db: MockDb, org: OrgRecord, now: number): AssignmentRecord[] {
  return db.assignments.filter((a) => a.orgId === org.id && a.kind === 'trust' && a.roleKey === 'trustee' && assignmentActive(a, now));
}

function memberDto(db: MockDb, a: AssignmentRecord, callerId: string, now: number): MemberDto {
  const person = db.people.find((p) => p.id === a.personId);
  if (!person) throw notFound('Member not found');
  const invite = db.invites.filter((i) => i.assignmentId === a.id && i.status === 'pending').sort((x, y) => y.createdAt - x.createdAt)[0];
  const status = person.status === 'invited' && invite ? (invite.validUntil < now ? 'expired' : 'pending') : 'active';
  const sessions = db.sessions.filter((s) => s.personId === person.id);
  const last = Math.max(person.lastActiveAt ?? 0, ...sessions.map((s) => s.lastActiveAt));
  const access = a.branchAccess ?? 'all';
  const schoolsLabel =
    access === 'all'
      ? 'All branches'
      : access.map((sid) => db.schools.find((s) => s.id === sid)?.name ?? sid).join(', ');
  return {
    id: a.id,
    personId: person.id,
    name: person.name,
    mobile: person.mobile,
    email: person.email,
    isYou: person.id === callerId,
    governanceRole: (a.governanceRole ?? 'Trustee') as GovernanceRole,
    level: (a.level ?? 'View only') as AccessLevel,
    branchAccess: access,
    schoolsLabel,
    status,
    lastActiveAt: status === 'active' && last > 0 ? new Date(last).toISOString() : undefined,
    invitedAt: invite ? new Date(invite.createdAt).toISOString() : undefined,
    expiresAt: invite ? new Date(invite.validUntil).toISOString() : undefined,
  };
}

const STATUS_ORDER = { active: 0, pending: 1, expired: 2 };

function membersDto(t: TrustCtx): MembersDto {
  const { db, org, person, ctx } = t;
  const members = trustAssignments(db, org, ctx.now)
    .map((a) => memberDto(db, a, person.id, ctx.now))
    .sort((a, b) => Number(b.level === 'Owner') - Number(a.level === 'Owner') || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
  return {
    members,
    ownerCount: members.filter((m) => m.level === 'Owner').length,
    maxOwners: MAX_OWNERS,
    schools: db.schools.filter((s) => s.orgId === org.id && s.status !== 'archived').map((s) => ({ id: s.id, name: s.name })),
  };
}

route('GET', '/trust/members', (ctx) => membersDto(requireTrust(ctx)));

function findMember(t: TrustCtx, memberId: string | undefined): AssignmentRecord {
  const a = trustAssignments(t.db, t.org, t.ctx.now).find((x) => x.id === memberId);
  if (!a) throw notFound('This member was not found.');
  return a;
}

function ownerCount(t: TrustCtx): number {
  return trustAssignments(t.db, t.org, t.ctx.now).filter((a) => a.level === 'Owner').length;
}

function assertBranches(t: TrustCtx, access: 'all' | string[]): void {
  if (access === 'all') return;
  const known = new Set(t.db.schools.filter((s) => s.orgId === t.org.id).map((s) => s.id));
  if (access.some((sid) => !known.has(sid))) throw badRequest('VALIDATION_ERROR', 'Pick at least one branch', { branchAccess: 'Pick at least one branch' });
}

route('POST', '/trust/members', (ctx) => {
  const t = requireTrust(ctx, 'members');
  const { db, org, person } = t;
  const data = validate(inviteMemberSchema, ctx.body);
  assertBranches(t, data.branchAccess);

  let invitee = findPersonByMobile(data.mobile);
  if (invitee && trustAssignments(db, org, ctx.now).some((a) => a.personId === invitee?.id)) {
    throw badRequest('ALREADY_MEMBER', 'This person is already a member', { mobile: 'This person is already a member' });
  }
  const email = data.email?.trim() || undefined;
  if (!invitee) {
    const other = email ? findPersonByEmail(email) : undefined;
    if (other) throw badRequest('EMAIL_IN_USE', 'This email belongs to another person', { email: 'This email belongs to another person' });
    invitee = {
      id: id('per'),
      name: data.name,
      mobile: data.mobile,
      email,
      status: 'invited',
      language: 'en',
      privacyAcceptedVersion: null,
      parentConsentPurposes: null,
    };
    db.people.push(invitee);
  } else if (invitee.status === 'left') {
    invitee.status = 'invited';
  }
  if (!invitee.email && email) invitee.email = email;

  const assignment: AssignmentRecord = {
    id: `asg_${id('t')}`,
    personId: invitee.id,
    roleKey: 'trustee',
    kind: 'trust',
    orgId: org.id,
    level: data.level,
    governanceRole: data.governanceRole,
    branchAccess: data.branchAccess,
    startsOn: today(ctx.now),
  };
  db.assignments.push(assignment);

  if (invitee.status === 'invited') {
    const token = id('inv');
    db.invites.push({
      token,
      personId: invitee.id,
      invitedBy: person.name,
      orgId: org.id,
      roleLabel: data.governanceRole,
      createdAt: ctx.now,
      validUntil: ctx.now + INVITE_VALID_MS,
      status: 'pending',
      assignmentId: assignment.id,
      resendCount: 0,
    });
    sendInviteMessages(invitee, org, person, token, data.governanceRole);
  } else {
    // Already has an account (another Trust, or staff): the new workspace appears at their next sign-in.
    const text = `${person.name} added you as ${data.governanceRole} of ${org.name} on Campusly. Open the app and choose this Trust.`;
    sendMessage('sms', invitee.mobile, text);
    sendMessage('whatsapp', invitee.mobile, text);
  }
  logEvent('member_invited', `${invitee.name}, ${data.governanceRole}, ${data.level}`, person.id);
  return memberDto(db, assignment, person.id, ctx.now);
});

function sendInviteMessages(invitee: PersonRecord, org: OrgRecord, by: PersonRecord, token: string, role: string): void {
  const text = `${by.name} invited you to join ${org.name} as ${role} on Campusly. Open ${INVITE_BASE_URL}${token} to accept. Valid for 7 days.`;
  sendMessage('sms', invitee.mobile, text);
  sendMessage('whatsapp', invitee.mobile, text);
  if (invitee.email) sendMessage('email', invitee.email, text);
}

route('PATCH', '/trust/members/:id', (ctx) => {
  const t = requireTrust(ctx, 'members');
  const { db, org, person } = t;
  const a = findMember(t, ctx.params.id);
  const data = validate(editMemberSchema, ctx.body);
  assertBranches(t, data.branchAccess);
  const wasOwner = a.level === 'Owner';
  if (wasOwner && !t.caps.manageOwners) throw forbidden('OWNER_ONLY', 'Only an Owner can edit another Owner');
  if (data.level === 'Owner' && !wasOwner) {
    throw badRequest('USE_MAKE_OWNER', 'Ownership is transferred with Make owner.', { level: 'Ownership is transferred with Make owner.' });
  }
  if (wasOwner && data.level !== 'Owner' && ownerCount(t) < 2) {
    throw badRequest('LAST_OWNER', 'A Trust must keep at least one Owner', { level: 'A Trust must keep at least one Owner' });
  }
  const target = db.people.find((p) => p.id === a.personId);
  if (target && data.email !== undefined && data.email !== '') {
    const other = findPersonByEmail(data.email);
    if (other && other.id !== target.id) throw badRequest('EMAIL_IN_USE', 'This email belongs to another person', { email: 'This email belongs to another person' });
    target.email = data.email;
  }
  const levelChanged = a.level !== data.level;
  a.level = data.level;
  a.governanceRole = data.governanceRole;
  a.branchAccess = data.branchAccess;
  if (levelChanged && target) {
    sendMessage('sms', target.mobile, `Your access level at ${org.name} is now ${data.level}.`);
  }
  logEvent('member_edited', `${target?.name ?? a.personId}, ${data.governanceRole}, ${data.level}`, person.id);
  return memberDto(db, a, person.id, ctx.now);
});

route('POST', '/trust/members/:id/resend', (ctx) => {
  const t = requireTrust(ctx, 'members');
  const { db, org, person } = t;
  const a = findMember(t, ctx.params.id);
  const invite = db.invites.filter((i) => i.assignmentId === a.id && i.status === 'pending').sort((x, y) => y.createdAt - x.createdAt)[0];
  const invitee = db.people.find((p) => p.id === a.personId);
  if (!invite || !invitee || invitee.status !== 'invited') throw badRequest('NOT_PENDING', 'This person has already accepted the invite.');
  hitHourlyLimit(`invite:${invitee.mobile}`, MAX_OTP_PER_HOUR, ctx.now, 'Too many requests. Try again later.');
  invite.createdAt = ctx.now;
  invite.validUntil = ctx.now + INVITE_VALID_MS;
  invite.resendCount = (invite.resendCount ?? 0) + 1;
  sendInviteMessages(invitee, org, person, invite.token, invite.roleLabel);
  logEvent('member_invite_resent', invitee.name, person.id);
  return memberDto(db, a, person.id, ctx.now);
});

route('DELETE', '/trust/members/:id', (ctx) => {
  const t = requireTrust(ctx, 'members');
  const { db, org, person } = t;
  const a = findMember(t, ctx.params.id);
  if (a.personId === person.id) throw badRequest('CANNOT_REMOVE_SELF', 'You cannot remove yourself');
  if (a.level === 'Owner') {
    if (!t.caps.manageOwners) throw forbidden('OWNER_ONLY', 'Only an Owner can edit another Owner');
    if (ownerCount(t) < 2) throw badRequest('LAST_OWNER', 'A Trust must keep at least one Owner');
  }
  const target = db.people.find((p) => p.id === a.personId);
  a.endsOn = yesterday(ctx.now);
  for (const inv of db.invites) if (inv.assignmentId === a.id && inv.status === 'pending') inv.status = 'revoked';
  // Removing ends the sessions that were using this Trust at once; past actions stay in the log.
  for (const s of db.sessions) {
    if (s.activeWorkspaceId === a.id && s.status === 'active') {
      s.status = 'ended';
      s.endedReason = 'admin';
    }
  }
  if (target && target.status === 'active') sendMessage('sms', target.mobile, `Your access to ${org.name} on Campusly was removed.`);
  logEvent('member_removed', `${target?.name ?? a.personId}, ${a.level}`, person.id);
  return { removed: true };
});

/* ---------- make owner (OTP to the person making the change) ---------- */

function transferTarget(t: TrustCtx, memberId: string | undefined): AssignmentRecord {
  const a = findMember(t, memberId);
  const target = t.db.people.find((p) => p.id === a.personId);
  if (a.level === 'Owner') throw badRequest('ALREADY_OWNER', 'This person is already an Owner.');
  if (!target || target.status !== 'active') throw badRequest('NOT_ACTIVE', 'This person has not accepted the invite yet.');
  if (ownerCount(t) >= MAX_OWNERS) throw badRequest('MAX_OWNERS', 'A Trust can have at most 2 Owners.');
  return a;
}

function challengeDto(ch: ChallengeRecord, now: number): MakeOwnerChallenge {
  return {
    challengeId: ch.id,
    maskedMobile: maskMobile(ch.mobile),
    expiresInSec: Math.max(0, Math.round((ch.expiresAt - now) / 1000)),
    resendAfterSec: Math.max(0, Math.round((ch.lastSentAt + OTP_RESEND_MS - now) / 1000)),
  };
}

const ownerOtpSms = (otp: string, who: string, org: string) => `${otp} is your Campusly code to make ${who} an Owner of ${org}. Valid for 5 minutes. Do not share it.`;

route('POST', '/trust/members/:id/make-owner', (ctx) => {
  const t = requireTrust(ctx, 'owner');
  const { db, person, org } = t;
  const a = transferTarget(t, ctx.params.id);
  assertNotBlocked(person.mobile, ctx.now);
  hitHourlyLimit(`otp:${person.mobile}`, MAX_OTP_PER_HOUR, ctx.now, 'Too many requests. Try again later.');
  const targetName = db.people.find((p) => p.id === a.personId)?.name ?? '';
  const ch: ChallengeRecord = {
    id: id('chl'),
    kind: 'owner_transfer',
    personId: person.id,
    mobile: person.mobile,
    otp: numericCode(6),
    createdAt: ctx.now,
    expiresAt: ctx.now + OTP_VALID_MS,
    lastSentAt: ctx.now,
    wrongTries: 0,
    targetAssignmentId: a.id,
  };
  db.challenges.push(ch);
  sendMessage('sms', person.mobile, ownerOtpSms(ch.otp, targetName, org.name));
  logEvent('owner_transfer_otp_sent', targetName, person.id);
  return challengeDto(ch, ctx.now);
});

function findTransfer(t: TrustCtx, challengeId: unknown): ChallengeRecord {
  const ch = t.db.challenges.find((c) => c.id === challengeId && c.kind === 'owner_transfer' && c.personId === t.person.id);
  if (!ch) throw new HttpError(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
  return ch;
}

route('POST', '/trust/make-owner/resend', (ctx) => {
  const t = requireTrust(ctx, 'owner');
  const ch = findTransfer(t, (ctx.body as { challengeId?: string }).challengeId);
  refreshOtp(ch, ctx.now);
  return challengeDto(ch, ctx.now);
});

route('POST', '/trust/make-owner/verify', (ctx) => {
  const t = requireTrust(ctx, 'owner');
  const { db, person, org } = t;
  const body = ctx.body as { challengeId?: string; otp?: string };
  const ch = findTransfer(t, body.challengeId);
  checkOtp(ch, String(body.otp ?? ''), ctx.now);
  const a = transferTarget(t, ch.targetAssignmentId);
  a.level = 'Owner';
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);
  const target = db.people.find((p) => p.id === a.personId);
  if (target) sendMessage('sms', target.mobile, `${person.name} made you an Owner of ${org.name} on Campusly.`);
  logEvent('owner_granted', `${target?.name ?? a.personId} by ${person.name}`, person.id);
  return memberDto(db, a, person.id, ctx.now);
});

/* ---------- checklist and home ---------- */

/** The free trial runs on one school, from the day it goes Live. Shown while it still runs. */
function trialOf(db: MockDb, org: OrgRecord, now: number): TrialDto | null {
  for (const school of db.schools.filter((x) => x.orgId === org.id)) {
    const b = schoolBilling(db, school, now);
    if (b.state === 'trial' && b.trialEndsOn && !b.paidAt) return { daysLeft: Math.max(1, b.daysLeft ?? 1), endsOn: b.trialEndsOn };
  }
  return null;
}

function visibleBilling(db: MockDb, org: OrgRecord, visible: 'all' | string[], now: number): HomeDto['billing'] {
  const rows = db.schools
    .filter((s) => s.orgId === org.id && s.status !== 'archived' && (visible === 'all' || visible.includes(s.id)))
    .map((s) => schoolBilling(db, s, now));
  const ending = rows.filter((r) => r.endsOn && r.state !== 'trial').sort((a, b) => (a.endsOn ?? '').localeCompare(b.endsOn ?? ''))[0];
  return {
    needAttention: rows.filter((r) => r.pay !== null || r.state === 'grace' || r.state === 'blocked').length,
    nextEnd: ending && ending.endsOn ? { schoolName: ending.schoolName, endsOn: ending.endsOn } : null,
    trialAvailable: org.trialAvailable === true,
  };
}

function checklistDto(t: TrustCtx): ChecklistDto {
  const { db, org, ctx } = t;
  const profileDone = profileDto(org).missing.length === 0;
  const docs = documentsDto(db, org);
  const documentsDone = docs.requiredTotal > 0 && docs.requiredUploaded === docs.requiredTotal;
  const agreementDone = agreementDto(db, org).accepted;
  // Done once anyone besides the first Owner is invited, or the Owner skips the step.
  const membersDone = trustAssignments(db, org, ctx.now).length > 1 || !!org.membersSkipped;
  const schools = db.schools.filter((s) => s.orgId === org.id && s.status !== 'archived');
  const hasSchool = schools.length > 0;
  const live = schools.some((s) => s.status === 'live');

  let branchLock: string | undefined;
  if (!profileDone && !agreementDone) branchLock = 'Complete the Trust profile and accept the agreement first.';
  else if (!profileDone) branchLock = 'Complete the Trust profile first.';
  else if (!agreementDone) branchLock = 'Accept the data processing agreement first.';

  // The first thing that is missing, so a locked step can send the user straight to it.
  const branchFix: ChecklistStepDto['lockedAction'] = !profileDone
    ? { label: 'Complete profile', to: '/trust/profile' }
    : !agreementDone
      ? { label: 'Accept now', to: '/trust/agreement', ownerOnly: true }
      : undefined;

  const step = (s: Omit<ChecklistStepDto, 'status'> & { done: boolean; locked?: string; fix?: ChecklistStepDto['lockedAction'] }): ChecklistStepDto => {
    const { done, locked, fix, ...rest } = s;
    return { ...rest, status: done ? 'done' : locked ? 'locked' : 'todo', lockedReason: done ? undefined : locked, lockedAction: done || !locked ? undefined : fix };
  };

  const steps: ChecklistStepDto[] = [
    step({ key: 'profile', title: 'Trust profile', why: 'Receipts and certificates carry these legal details.', buttonLabel: 'Complete profile', to: '/trust/profile', done: profileDone }),
    step({ key: 'members', title: 'Governance members', why: 'Give each trustee the right access.', buttonLabel: 'Invite members', to: '/trust/members', done: membersDone, skippable: true }),
    step({ key: 'branches', title: 'Branches (schools)', why: 'Everything else belongs to a school.', buttonLabel: 'Create school', to: '/schools/new/basics', done: hasSchool, locked: branchLock, fix: branchFix }),
    step({ key: 'documents', title: 'Trust documents', why: 'Collected once and reused for payment gateway checks.', buttonLabel: 'Upload documents', to: '/trust/documents', done: documentsDone }),
    step({ key: 'agreement', title: 'Data processing agreement', why: 'The law needs a contract between your Trust and us.', buttonLabel: 'Read and accept', to: '/trust/agreement', done: agreementDone, ownerOnly: true }),
    step({ key: 'first_school', title: 'First school Live', why: 'Schools go Live when the UDISE code and setup are ready.', buttonLabel: 'Open school', to: '/schools', done: live, locked: hasSchool ? undefined : 'Create a school first.', fix: { label: 'Create school', to: '/schools/new/basics' } }),
  ];
  return { trustName: org.name, trial: trialOf(db, org, ctx.now), steps, done: steps.filter((s) => s.status === 'done').length, total: steps.length };
}

route('GET', '/trust/checklist', (ctx) => checklistDto(requireTrust(ctx)));

route('POST', '/trust/checklist/skip-members', (ctx) => {
  const t = requireTrust(ctx, 'setup');
  t.org.membersSkipped = true;
  return checklistDto(t);
});

route('GET', '/trust/home', (ctx) => {
  const t = requireTrust(ctx);
  const { db, org, assignment } = t;
  const checklist = checklistDto(t);
  const members = membersDto(t).members;
  const visible = assignment.branchAccess ?? 'all';
  const billing = visibleBilling(db, org, visible, ctx.now);
  const home: HomeDto = {
    trustName: org.name,
    trial: checklist.trial,
    billing,
    schools: db.schools
      .filter((s) => s.orgId === org.id && s.status !== 'archived' && (visible === 'all' || visible.includes(s.id)))
      .map((s) => ({ id: s.id, name: s.name, code: s.code, status: s.status })),
    checklist: { done: checklist.done, total: checklist.total, next: checklist.steps.find((s) => s.status === 'todo') ?? null },
    members: {
      active: members.filter((m) => m.status === 'active').length,
      pending: members.filter((m) => m.status === 'pending').length,
      expired: members.filter((m) => m.status === 'expired').length,
    },
    pendingInvites: members.filter((m) => m.status !== 'active'),
  };
  return home;
});
