import { z } from 'zod';
import type {
  AuthResult,
  ConsentRequest,
  DeviceDto,
  InviteDto,
} from '@/api/dto/auth';
import { emailSchema, mobileSchema, otpSchema, passwordProblems, PASSWORD_RULE, passwordSchema } from '@/lib/validation';
import { maskMobile } from '@/lib/format';
import { numericCode } from '@/lib/ids';
import { getDb, type PersonRecord } from '../db';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { requireSession, route, type RequestCtx } from '../server';
import {
  assertNotBlocked,
  BLOCK_MS,
  buildSessionDto,
  challengeDto,
  checkOtp,
  createSession,
  findPersonByEmail,
  findPersonByMobile,
  logEvent,
  MAX_PASSWORD_FAILS,
  rate,
  recordLastUsed,
  refreshOtp,
  sendMessage,
  startOtpChallenge,
  workspacesFor,
} from '../services';

export const NO_ACCOUNT_MESSAGE =
  'No active account uses this number. Check it, or contact your school office to add it.';
export const WRONG_LOGIN_MESSAGE = 'Incorrect email or password';

/** Parse a request body with zod; failures become a 400 with per-field messages. */
export function validate<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    fields[key] ??= issue.message;
  }
  const first = Object.values(fields)[0] ?? 'Check the highlighted fields.';
  throw badRequest('VALIDATION_ERROR', first, fields);
}

function hasLogin(person: PersonRecord): boolean {
  if (person.status === 'left' || person.status === 'no_login') return false;
  const db = getDb();
  return db.assignments.some((a) => a.personId === person.id);
}

function authResult(person: PersonRecord, ctx: RequestCtx, opts?: { twoStepDone?: boolean; surface?: 'school' | 'console' }): AuthResult {
  const session = createSession(person, opts?.surface ?? 'school', ctx, { twoStepDone: opts?.twoStepDone });
  return { token: session.token, session: buildSessionDto(session, person, ctx.now) };
}

/* ---------- Mobile + OTP (screens 1, 2, 4) ---------- */

route('POST', '/auth/otp/request', (ctx) => {
  const { mobile } = validate(z.object({ mobile: mobileSchema }), ctx.body);
  const person = findPersonByMobile(mobile);
  if (!person || !hasLogin(person)) {
    logEvent('otp_unknown_number', maskMobile(mobile), undefined, 'failed');
    throw new HttpError(404, 'NO_ACCOUNT', NO_ACCOUNT_MESSAGE);
  }
  assertNotBlocked(mobile, ctx.now);
  const { ch } = startOtpChallenge(person, ctx.now);
  return challengeDto(ch);
});

route('POST', '/auth/otp/resend', (ctx) => {
  const { challengeId } = validate(z.object({ challengeId: z.string() }), ctx.body);
  const ch = getDb().challenges.find((c) => c.id === challengeId && c.kind === 'otp');
  if (!ch) throw badRequest('CHALLENGE_NOT_FOUND', 'This code is no longer valid. Request a new one.');
  refreshOtp(ch, ctx.now);
  return challengeDto(ch, 'whatsapp');
});

route('POST', '/auth/otp/verify', (ctx) => {
  const { challengeId, otp } = validate(z.object({ challengeId: z.string(), otp: otpSchema }), ctx.body);
  const db = getDb();
  const ch = db.challenges.find((c) => c.id === challengeId && c.kind === 'otp');
  if (!ch) throw badRequest('CHALLENGE_NOT_FOUND', 'This code is no longer valid. Request a new one.');
  checkOtp(ch, otp, ctx.now);
  const person = db.people.find((p) => p.id === ch.personId);
  if (!person) throw notFound();
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);
  if (person.status === 'invited') person.status = 'active';
  if (ch.inviteToken) {
    const invite = db.invites.find((i) => i.token === ch.inviteToken);
    if (invite) invite.status = 'accepted';
  }
  return authResult(person, ctx);
});

/* ---------- Email + password (screens 5 to 9) ---------- */

route('POST', '/auth/email/sign-in', (ctx) => {
  const { email, password } = validate(z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') }), ctx.body);
  const db = getDb();
  const person = findPersonByEmail(email);
  const lock = rate(`pwd:${email.toLowerCase()}`);
  if (lock.blockedUntil && lock.blockedUntil > ctx.now) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', 'Too many attempts. Try again in 15 minutes or use OTP sign-in.', {
      details: { retryAfterSec: Math.ceil((lock.blockedUntil - ctx.now) / 1000) },
    });
  }
  const emailAllowed =
    !!person && db.assignments.some((a) => a.personId === person.id && !!a.orgId && db.orgs.find((o) => o.id === a.orgId)?.emailSignIn);
  if (person && hasLogin(person) && !emailAllowed) {
    throw new HttpError(403, 'EMAIL_SIGN_IN_OFF', 'Email sign-in is not turned on for your organization. Use your mobile number.');
  }
  if (!person || !hasLogin(person) || person.password !== password || !person.emailVerified) {
    lock.fails = (lock.fails ?? 0) + 1;
    logEvent('password_failed', email, person?.id, 'failed');
    if (lock.fails >= MAX_PASSWORD_FAILS) {
      lock.blockedUntil = ctx.now + BLOCK_MS;
      lock.fails = 0;
      logEvent('account_locked', email, person?.id, 'failed');
      throw new HttpError(423, 'ACCOUNT_LOCKED', 'Too many attempts. Try again in 15 minutes or use OTP sign-in.', {
        details: { retryAfterSec: BLOCK_MS / 1000 },
      });
    }
    throw new HttpError(401, 'WRONG_CREDENTIALS', WRONG_LOGIN_MESSAGE);
  }
  lock.fails = 0;
  return authResult(person, ctx);
});

route('POST', '/auth/password/forgot', (ctx) => {
  const { email } = validate(z.object({ email: emailSchema }), ctx.body);
  const person = findPersonByEmail(email);
  if (person && hasLogin(person)) {
    const db = getDb();
    const token = `reset_${numericCode(8)}`;
    db.resets.push({ token, email: email.toLowerCase(), expiresAt: ctx.now + 30 * 60_000, used: false });
    sendMessage('email', email, `Reset your Campusly password: /reset-password?token=${token} (valid for 30 minutes).`);
    logEvent('password_reset_requested', email, person.id);
  }
  // Always the same answer: never reveal whether the email has an account.
  return { sent: true };
});

route('GET', '/auth/password/reset/:token', (ctx) => {
  const r = getDb().resets.find((x) => x.token === ctx.params.token);
  if (!r) return { valid: false, reason: 'unknown' };
  if (r.used) return { valid: false, reason: 'used' };
  if (r.expiresAt < ctx.now) return { valid: false, reason: 'expired' };
  return { valid: true };
});

route('POST', '/auth/password/reset', (ctx) => {
  const { token, password } = validate(z.object({ token: z.string(), password: passwordSchema }), ctx.body);
  const db = getDb();
  const r = db.resets.find((x) => x.token === token);
  if (!r || r.used || r.expiresAt < ctx.now) {
    throw new HttpError(410, 'RESET_LINK_INVALID', 'This link has expired or was already used. Ask for a new one.');
  }
  const problems = passwordProblems(password);
  if (problems.length) throw badRequest('VALIDATION_ERROR', PASSWORD_RULE, { password: problems[0] ?? PASSWORD_RULE });
  const person = findPersonByEmail(r.email);
  if (person) {
    person.password = password;
    rate(`pwd:${r.email}`).blockedUntil = undefined;
    logEvent('password_changed', r.email, person.id);
  }
  r.used = true;
  return { ok: true };
});

/* ---------- Invite landing (screen 10) ---------- */

function inviteDto(token: string, now: number): InviteDto {
  const db = getDb();
  const inv = db.invites.find((i) => i.token === token);
  if (!inv) throw notFound('This invite link is not valid.');
  const person = db.people.find((p) => p.id === inv.personId);
  const org = db.orgs.find((o) => o.id === inv.orgId);
  const school = inv.schoolId ? db.schools.find((s) => s.id === inv.schoolId) : undefined;
  let status: InviteDto['status'] = 'valid';
  if (inv.status === 'accepted') status = 'accepted';
  else if (inv.status === 'revoked') status = 'revoked';
  else if (inv.validUntil < now) status = 'expired';
  return {
    token,
    status,
    invitedBy: inv.invitedBy,
    organizationName: org?.name ?? '',
    schoolName: school?.name,
    roleLabel: inv.roleLabel,
    validUntil: new Date(inv.validUntil).toISOString(),
    maskedMobile: maskMobile(person?.mobile ?? ''),
  };
}

route('GET', '/auth/invites/:token', (ctx) => inviteDto(ctx.params.token ?? '', ctx.now));

route('POST', '/auth/invites/:token/start', (ctx) => {
  const dto = inviteDto(ctx.params.token ?? '', ctx.now);
  if (dto.status !== 'valid') throw new HttpError(410, 'INVITE_NOT_VALID', 'This invite can no longer be used.');
  const db = getDb();
  const inv = db.invites.find((i) => i.token === dto.token);
  const person = db.people.find((p) => p.id === inv?.personId);
  if (!person) throw notFound();
  const { ch } = startOtpChallenge(person, ctx.now, dto.token);
  return challengeDto(ch);
});

/* ---------- Session (screens 3, 12, 17, 20) ---------- */

route('GET', '/auth/session', (ctx) => {
  const { session, person } = requireSession(ctx);
  return buildSessionDto(session, person, ctx.now);
});

route('POST', '/auth/session/workspace', (ctx) => {
  const { workspaceId } = validate(z.object({ workspaceId: z.string() }), ctx.body);
  const { session, person } = requireSession(ctx);
  const ws = workspacesFor(person, ctx.now).find((w) => w.id === workspaceId);
  if (!ws) throw forbidden('NOT_YOUR_WORKSPACE', 'This workspace is not available to you.');
  if (ws.status === 'paused') throw new HttpError(403, 'ACCESS_PAUSED', 'This organization is suspended. Contact Campusly support.');
  session.activeWorkspaceId = ws.id;
  recordLastUsed(person, ws.id, ctx.now);
  logEvent('workspace_switch', `${ws.organization.name} · ${ws.roleLabel}`, person.id);
  return buildSessionDto(session, person, ctx.now);
});

route('POST', '/auth/sign-out', (ctx) => {
  const { session, person } = requireSession(ctx);
  session.status = 'signed_out';
  session.endedReason = 'signed_out';
  logEvent('sign_out', session.deviceName, person.id);
  return { ok: true };
});

route('POST', '/auth/privacy/accept', (ctx) => {
  const { version } = validate(z.object({ version: z.string() }), ctx.body);
  const { session, person } = requireSession(ctx);
  const db = getDb();
  if (version !== db.privacyNotice.currentVersion) throw badRequest('NOTICE_VERSION', 'The notice was updated. Please read the new version.');
  person.privacyAcceptedVersion = version;
  logEvent('privacy_accepted', `v${version}`, person.id);
  return buildSessionDto(session, person, ctx.now);
});

route('POST', '/auth/consent', (ctx) => {
  const { purposes } = validate(z.object({ purposes: z.array(z.string()) }), ctx.body) as ConsentRequest;
  const { session, person } = requireSession(ctx);
  if (!purposes.includes('school_records')) {
    throw badRequest('CONSENT_REQUIRED', 'Turn on School records of your child to use the app. The other choices are up to you.');
  }
  person.parentConsentPurposes = purposes;
  logEvent('parent_consent_given', purposes.join(', '), person.id);
  return buildSessionDto(session, person, ctx.now);
});

route('POST', '/auth/consent/decline', (ctx) => {
  const { person } = requireSession(ctx);
  logEvent('parent_consent_declined', '', person.id);
  return { ok: true };
});

route('POST', '/auth/profile', (ctx) => {
  const { profileId } = validate(z.object({ profileId: z.string() }), ctx.body);
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const isStudent = profileId.startsWith('prof_student_');
  const studentId = profileId.replace('prof_student_', '');
  const login = isStudent ? person.studentLogins?.find((s) => s.studentId === studentId) : undefined;
  if (isStudent && !login) throw notFound();
  if (login?.paused) throw forbidden('LOGIN_PAUSED', 'Your school has paused your login. Ask your class teacher.');
  const ws = db.assignments.find(
    (a) => a.personId === person.id && a.roleKey === (isStudent ? 'student' : 'parent') && (!isStudent || a.studentId === studentId),
  );
  if (!ws) throw notFound();
  session.chosenProfileId = profileId;
  session.activeWorkspaceId = ws.id;
  recordLastUsed(person, ws.id, ctx.now);
  return buildSessionDto(session, person, ctx.now);
});

/* ---------- Devices (screen 11) ---------- */

route('GET', '/auth/devices', (ctx) => {
  const { session, person } = requireSession(ctx);
  return getDb()
    .sessions.filter((s) => s.personId === person.id && s.status === 'active')
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
    .map<DeviceDto>((s) => ({
      id: s.id,
      name: s.deviceName,
      platform: s.platform,
      city: s.city,
      firstSeenAt: new Date(s.firstSeenAt).toISOString(),
      lastActiveAt: new Date(s.lastActiveAt).toISOString(),
      current: s.id === session.id,
    }));
});

route('POST', '/auth/devices/sign-out-others', (ctx) => {
  const { session, person } = requireSession(ctx);
  let count = 0;
  for (const s of getDb().sessions) {
    if (s.personId === person.id && s.status === 'active' && s.id !== session.id) {
      s.status = 'ended';
      s.endedReason = 'everywhere';
      count += 1;
    }
  }
  logEvent('log_out_everywhere', `${count} sessions`, person.id);
  return { ended: count };
});

route('DELETE', '/auth/devices/:id', (ctx) => {
  const { person } = requireSession(ctx);
  const target = getDb().sessions.find((s) => s.id === ctx.params.id && s.personId === person.id);
  if (!target) throw notFound();
  target.status = 'signed_out';
  target.endedReason = 'signed_out';
  logEvent('device_signed_out', target.deviceName, person.id);
  return { ok: true };
});
