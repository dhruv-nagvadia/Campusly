import type { OtpChallengeDto, ProfileOption, SessionDto, WorkspaceDto } from '@/api/dto/auth';
import { ROLE_LABELS } from '@/domain/roles';
import { initialsOf, maskMobile } from '@/lib/format';
import { id, numericCode } from '@/lib/ids';
import {
  getDb,
  seedState,
  type AssignmentRecord,
  type ChallengeRecord,
  type PersonRecord,
  type RateRecord,
  type SessionRecord,
} from './db';
import { blockedSince } from './billingService';
import { HttpError, tooMany } from './http';
import { WEB_IDLE_MS, type RequestCtx } from './server';

/** Shared building blocks for the mock handlers. Business rules cite the SRS (see flow 1 brief). */

export const OTP_VALID_MS = 5 * 60_000;
export const OTP_RESEND_MS = 30_000;
export const OTP_MAX_TRIES = 5;
export const BLOCK_MS = 15 * 60_000;
export const MAX_OTP_PER_HOUR = 5;
export const MAX_PASSWORD_FAILS = 5;
/** Data of an unpaid organization is kept 1 year (flow 2 brief, Q13). */
export const DATA_KEPT_MS = 365 * 86_400_000;

/* ---------- security events and messages ---------- */

export function logEvent(type: string, detail: string, personId?: string, result: 'ok' | 'failed' = 'ok'): void {
  if (seedState.building) return;
  getDb().events.push({ id: id('evt'), at: Date.now(), type, personId, detail, result });
}

export function sendMessage(channel: 'sms' | 'whatsapp' | 'email', to: string, body: string): void {
  if (seedState.building) return;
  const db = getDb();
  db.outbox.unshift({ id: id('msg'), channel, to, body, sentAt: Date.now() });
  db.outbox.splice(30);
}

/* ---------- rate limits ---------- */

export function rate(key: string): RateRecord {
  const db = getDb();
  let r = db.rates.find((x) => x.key === key);
  if (!r) {
    r = { key, times: [] };
    db.rates.push(r);
  }
  return r;
}

/** Throws 429 when `limit` hits in the last hour are used up; otherwise records this hit. */
export function hitHourlyLimit(key: string, limit: number, now: number, message: string): void {
  const r = rate(key);
  r.times = r.times.filter((t) => now - t < 3_600_000);
  if (r.times.length >= limit) {
    const first = r.times[0] ?? now;
    throw tooMany(message, Math.ceil((first + 3_600_000 - now) / 1000));
  }
  r.times.push(now);
}

/* ---------- people and workspaces ---------- */

export function findPersonByMobile(mobile: string): PersonRecord | undefined {
  return getDb().people.find((p) => p.mobile === mobile && p.mobile !== '');
}

export function findPersonByEmail(email: string): PersonRecord | undefined {
  const e = email.trim().toLowerCase();
  return getDb().people.find((p) => p.email?.toLowerCase() === e);
}

export function assignmentActive(a: AssignmentRecord, now: number): boolean {
  const start = new Date(a.startsOn).getTime();
  const end = a.endsOn ? new Date(a.endsOn).getTime() : Infinity;
  return start <= now && now <= end;
}

export function workspacesFor(person: PersonRecord, now: number): WorkspaceDto[] {
  const db = getDb();
  const out: WorkspaceDto[] = [];
  for (const a of db.assignments.filter((x) => x.personId === person.id && assignmentActive(x, now))) {
    const org = a.orgId ? db.orgs.find((o) => o.id === a.orgId) : undefined;
    const school = a.schoolId ? db.schools.find((s) => s.id === a.schoolId) : undefined;
    const paused = org?.status === 'suspended' || school?.status === 'suspended';
    // A school whose paid year or free trial ended is blocked for the people working in it; the Trust workspace stays open so an Owner can pay.
    const since = a.kind === 'school' && school ? blockedSince(db, school, now) : undefined;
    if (a.kind !== 'platform' && !org) continue;
    out.push({
      id: a.id,
      kind: a.kind,
      roleKey: a.roleKey,
      roleLabel: ROLE_LABELS[a.roleKey],
      level: a.level,
      organization: org ? { id: org.id, name: org.name } : { id: 'platform', name: 'Campusly' },
      school: school ? { id: school.id, name: school.name, code: school.code } : undefined,
      status: paused ? 'paused' : 'active',
      pausedReason: paused ? 'Access paused' : undefined,
      billingBlock: since ? { since: new Date(since).toISOString(), dataKeptUntil: new Date(since + DATA_KEPT_MS).toISOString() } : undefined,
    });
  }
  return out;
}

function profilesFor(person: PersonRecord): ProfileOption[] | null {
  const logins = person.studentLogins ?? [];
  const hasParent = getDb().assignments.some((a) => a.personId === person.id && a.roleKey === 'parent');
  if (logins.length === 0 || !hasParent) return null;
  const profiles: ProfileOption[] = logins.map((s) => ({
    id: `prof_student_${s.studentId}`,
    kind: 'student',
    name: s.name,
    subtitle: `Student · ${s.className}`,
    paused: s.paused,
    pausedReason: s.paused ? 'Your school has paused your login. Ask your class teacher.' : undefined,
  }));
  const kids = logins.map((s) => s.name.split(' ')[0]).join(' and ');
  profiles.push({ id: `prof_parent_${person.id}`, kind: 'parent', name: person.name, subtitle: `Parent of ${kids}` });
  return profiles;
}

export function recordLastUsed(person: PersonRecord, workspaceId: string, now: number): void {
  person.lastWorkspace = { id: workspaceId, at: now };
}

export function buildSessionDto(session: SessionRecord, person: PersonRecord, now: number): SessionDto {
  const db = getDb();
  const last = person.lastWorkspace;
  // The last used workspace is listed first.
  const workspaces = workspacesFor(person, now)
    .map((w) => (last && w.id === last.id ? { ...w, lastUsedAt: new Date(last.at).toISOString() } : w))
    .sort((a, b) => Number(!!b.lastUsedAt) - Number(!!a.lastUsedAt));
  const profiles = profilesFor(person);
  return {
    sessionId: session.id,
    surface: session.surface,
    user: {
      id: person.id,
      name: person.name,
      initials: initialsOf(person.name),
      mobileMasked: maskMobile(person.mobile),
      email: person.email,
      language: 'en',
    },
    workspaces,
    activeWorkspaceId: session.activeWorkspaceId,
    privacyNotice: {
      currentVersion: db.privacyNotice.currentVersion,
      acceptedVersion: person.privacyAcceptedVersion,
      updatedOn: db.privacyNotice.updatedOn,
    },
    parentConsent: {
      required: workspaces.some((w) => w.kind === 'parent'),
      given: person.parentConsentPurposes !== null,
    },
    sharedNumber: profiles ? { profiles, chosenProfileId: session.chosenProfileId } : null,
    twoStepDone: session.twoStepDone,
    idleExpiresAt: new Date(session.idleExpiresAt).toISOString(),
  };
}

/* ---------- sessions ---------- */

const OTHER_DEVICES = [
  { name: 'Redmi Note 13', platform: 'Android 15', city: 'Ahmedabad', agoDays: 1 },
  { name: 'Chrome on Windows 11', platform: 'Web', city: 'Vadodara', agoDays: 6 },
];

export function createSession(
  person: PersonRecord,
  surface: 'school' | 'console',
  ctx: RequestCtx,
  opts: { twoStepDone?: boolean; seedOtherDevices?: boolean } = {},
): SessionRecord {
  const db = getDb();
  const now = ctx.now;
  const known = db.sessions.some((s) => s.personId === person.id && s.deviceName === ctx.device.name);
  const hadSessions = db.sessions.some((s) => s.personId === person.id);
  const session: SessionRecord = {
    id: id('ses'),
    token: id('tok'),
    personId: person.id,
    surface,
    deviceName: ctx.device.name,
    platform: ctx.device.platform,
    city: 'Ahmedabad',
    firstSeenAt: now,
    lastActiveAt: now,
    idleExpiresAt: now + WEB_IDLE_MS,
    status: 'active',
    activeWorkspaceId: null,
    chosenProfileId: null,
    twoStepDone: opts.twoStepDone ?? surface === 'school',
  };
  // Demo: give every person two other signed-in devices so the Devices screen has content.
  if (
    opts.seedOtherDevices !== false &&
    !db.sessions.some((s) => s.personId === person.id && s.status === 'active' && s.deviceName !== ctx.device.name)
  ) {
    for (const d of OTHER_DEVICES) {
      db.sessions.push({
        id: id('ses'),
        token: id('tok'),
        personId: person.id,
        surface,
        deviceName: d.name,
        platform: d.platform,
        city: d.city,
        firstSeenAt: now - (d.agoDays + 10) * 86_400_000,
        lastActiveAt: now - d.agoDays * 86_400_000,
        idleExpiresAt: now + WEB_IDLE_MS,
        status: 'active',
        activeWorkspaceId: null,
        chosenProfileId: null,
        twoStepDone: true,
      });
    }
  }
  db.sessions.push(session);
  if (!known && hadSessions) {
    sendMessage(
      'sms',
      person.mobile,
      `Your account was used on a new device (${session.deviceName}, ${session.city}) at ${new Date(now).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}. If this was not you, open Devices and log out everywhere.`,
    );
  }
  logEvent('sign_in', `${session.deviceName}, ${session.city}`, person.id);
  autoPickWorkspace(session, person, now);
  return session;
}

/** One active workspace (and no shared-number choice) skips the chooser (US-01-03). */
export function autoPickWorkspace(session: SessionRecord, person: PersonRecord, now: number): void {
  const ws = workspacesFor(person, now);
  const profiles = profilesFor(person);
  if (profiles) return;
  const active = ws.filter((w) => w.status === 'active');
  if (ws.length === 1 && active.length === 1 && active[0]) session.activeWorkspaceId = active[0].id;
}

/* ---------- OTP challenges ---------- */

export function startOtpChallenge(person: PersonRecord, now: number, inviteToken?: string): { ch: ChallengeRecord } {
  const db = getDb();
  hitHourlyLimit(`otp:${person.mobile}`, MAX_OTP_PER_HOUR, now, 'Too many requests. Try again later.');
  const ch: ChallengeRecord = {
    id: id('chl'),
    kind: 'otp',
    personId: person.id,
    mobile: person.mobile,
    otp: numericCode(6),
    createdAt: now,
    expiresAt: now + OTP_VALID_MS,
    lastSentAt: now,
    wrongTries: 0,
    inviteToken,
  };
  db.challenges.push(ch);
  sendMessage('sms', person.mobile, otpSms(ch.otp));
  logEvent('otp_sent', maskMobile(person.mobile), person.id);
  return { ch };
}

export const otpSms = (otp: string) => `${otp} is your Campusly sign-in code. Valid for 5 minutes. Do not share it.`;

/** OTP challenge for a mobile that has no account yet ("Start your Trust"). */
export function startSignupChallenge(mobile: string, now: number): ChallengeRecord {
  const db = getDb();
  hitHourlyLimit(`otp:${mobile}`, MAX_OTP_PER_HOUR, now, 'Too many requests. Try again later.');
  const ch: ChallengeRecord = {
    id: id('chl'),
    kind: 'signup',
    personId: '',
    mobile,
    otp: numericCode(6),
    createdAt: now,
    expiresAt: now + OTP_VALID_MS,
    lastSentAt: now,
    wrongTries: 0,
  };
  db.challenges.push(ch);
  sendMessage('sms', mobile, otpSms(ch.otp));
  logEvent('signup_otp_sent', maskMobile(mobile));
  return ch;
}

export function challengeDto(ch: ChallengeRecord, channel: 'sms' | 'whatsapp' = 'sms'): OtpChallengeDto {
  return {
    challengeId: ch.id,
    maskedMobile: maskMobile(ch.mobile),
    expiresInSec: Math.max(0, Math.round((ch.expiresAt - Date.now()) / 1000)),
    resendAfterSec: Math.max(0, Math.round((ch.lastSentAt + OTP_RESEND_MS - Date.now()) / 1000)),
    channel,
  };
}

export function otpBlockedError(untilMs: number, now: number): HttpError {
  return new HttpError(423, 'OTP_BLOCKED', 'Too many attempts. Try again in 15 minutes.', {
    details: { retryAfterSec: Math.max(1, Math.ceil((untilMs - now) / 1000)) },
  });
}

/** Throws 423 while this mobile is blocked after too many wrong codes. */
export function assertNotBlocked(mobile: string, now: number): void {
  const block = rate(`otpblock:${mobile}`);
  if (block.blockedUntil && block.blockedUntil > now) throw otpBlockedError(block.blockedUntil, now);
}

/** Check a code against a challenge: block, expiry, wrong tries (5 tries, then 15 minutes). Throws on failure. */
export function checkOtp(ch: ChallengeRecord, otp: string, now: number): void {
  assertNotBlocked(ch.mobile, now);
  if (ch.expiresAt < now) throw new HttpError(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
  if (ch.otp === otp) return;
  ch.wrongTries += 1;
  logEvent('otp_failed', maskMobile(ch.mobile), ch.personId || undefined, 'failed');
  if (ch.wrongTries >= OTP_MAX_TRIES) {
    const block = rate(`otpblock:${ch.mobile}`);
    block.blockedUntil = now + BLOCK_MS;
    logEvent('otp_blocked', maskMobile(ch.mobile), ch.personId || undefined, 'failed');
    throw otpBlockedError(block.blockedUntil, now);
  }
  throw new HttpError(400, 'OTP_INVALID', 'Incorrect OTP', { details: { triesLeft: OTP_MAX_TRIES - ch.wrongTries } });
}

/** Send a new code on an existing challenge: 30 s between sends, 5 per hour. */
export function refreshOtp(ch: ChallengeRecord, now: number): void {
  const wait = ch.lastSentAt + OTP_RESEND_MS - now;
  if (wait > 0) {
    throw new HttpError(429, 'RESEND_TOO_SOON', 'Wait a moment before asking for another code.', {
      details: { retryAfterSec: Math.ceil(wait / 1000) },
    });
  }
  hitHourlyLimit(`otp:${ch.mobile}`, MAX_OTP_PER_HOUR, now, 'Too many requests. Try again later.');
  ch.otp = numericCode(6);
  ch.expiresAt = now + OTP_VALID_MS;
  ch.lastSentAt = now;
  sendMessage('sms', ch.mobile, otpSms(ch.otp));
  sendMessage('whatsapp', ch.mobile, otpSms(ch.otp));
}
