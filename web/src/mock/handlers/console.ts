import { z } from 'zod';
import type { AuthenticatorSetupDto, AuthenticatorVerifyResult, ConsoleChallengeDto } from '@/api/dto/auth';
import { maskMobile } from '@/lib/format';
import { id, numericCode } from '@/lib/ids';
import { emailSchema, otpSchema } from '@/lib/validation';
import { getDb, type ChallengeRecord, type PersonRecord } from '../db';
import { HttpError, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import {
  BLOCK_MS,
  buildSessionDto,
  createSession,
  findPersonByEmail,
  logEvent,
  MAX_PASSWORD_FAILS,
  OTP_MAX_TRIES,
  OTP_VALID_MS,
  otpSms,
  rate,
  sendMessage,
} from '../services';
import { totpValid } from '../totp';
import { validate, WRONG_LOGIN_MESSAGE } from './auth';

/** Platform console sign-in: email + password, then an authenticator code (screens 14, 15, 19). */

const LOCK_MESSAGE = 'Too many attempts. Try again in 15 minutes.';

function isConsoleUser(person: PersonRecord): boolean {
  return getDb().assignments.some((a) => a.personId === person.id && a.kind === 'platform');
}

function challengeFor(ctx: RequestCtx, id_: string): ChallengeRecord {
  const ch = getDb().challenges.find((c) => c.id === id_ && c.kind === 'console');
  if (!ch || !ch.passwordOk || ch.expiresAt < ctx.now) {
    throw new HttpError(400, 'CHALLENGE_NOT_FOUND', 'Your sign-in timed out. Sign in again.');
  }
  return ch;
}

function lockCheck(personId: string, now: number): void {
  const lock = rate(`console:${personId}`);
  if (lock.blockedUntil && lock.blockedUntil > now) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', LOCK_MESSAGE, {
      details: { retryAfterSec: Math.ceil((lock.blockedUntil - now) / 1000) },
    });
  }
}

function failTwoStep(personId: string, ch: ChallengeRecord, now: number): never {
  const lock = rate(`console:${personId}`);
  ch.wrongTries += 1;
  logEvent('console_two_step_failed', '', personId, 'failed');
  if (ch.wrongTries >= OTP_MAX_TRIES) {
    lock.blockedUntil = now + BLOCK_MS;
    ch.wrongTries = 0;
    logEvent('console_locked', 'Other platform admins alerted', personId, 'failed');
    throw new HttpError(423, 'ACCOUNT_LOCKED', LOCK_MESSAGE, { details: { retryAfterSec: BLOCK_MS / 1000 } });
  }
  throw new HttpError(400, 'CODE_INVALID', 'Incorrect code', { details: { triesLeft: OTP_MAX_TRIES - ch.wrongTries } });
}

route('POST', '/console/auth/sign-in', (ctx) => {
  const { email, password } = validate(z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') }), ctx.body);
  const db = getDb();
  const person = findPersonByEmail(email);
  const lock = rate(`consolepwd:${email.toLowerCase()}`);
  if (lock.blockedUntil && lock.blockedUntil > ctx.now) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', LOCK_MESSAGE, { details: { retryAfterSec: Math.ceil((lock.blockedUntil - ctx.now) / 1000) } });
  }
  // Same answer for "no such user", "not a platform user" and "wrong password" (US-01-06).
  if (!person || !isConsoleUser(person) || person.password !== password) {
    lock.fails = (lock.fails ?? 0) + 1;
    logEvent('console_password_failed', email, person?.id, 'failed');
    if (lock.fails >= MAX_PASSWORD_FAILS) {
      lock.blockedUntil = ctx.now + BLOCK_MS;
      lock.fails = 0;
      throw new HttpError(423, 'ACCOUNT_LOCKED', LOCK_MESSAGE, { details: { retryAfterSec: BLOCK_MS / 1000 } });
    }
    throw new HttpError(401, 'WRONG_CREDENTIALS', WRONG_LOGIN_MESSAGE);
  }
  lock.fails = 0;
  const ch: ChallengeRecord = {
    id: id('chl'),
    kind: 'console',
    personId: person.id,
    mobile: person.consoleMobile ?? person.mobile,
    otp: '',
    createdAt: ctx.now,
    expiresAt: ctx.now + 15 * 60_000,
    lastSentAt: 0,
    wrongTries: 0,
    passwordOk: true,
  };
  db.challenges.push(ch);
  const dto: ConsoleChallengeDto = {
    challengeId: ch.id,
    needsSetup: !person.authenticatorSecret,
    maskedMobile: maskMobile(ch.mobile),
    backupCodesLeft: person.backupCodes?.length ?? 0,
  };
  return dto;
});

route('POST', '/console/auth/sms-fallback', (ctx) => {
  const { challengeId } = validate(z.object({ challengeId: z.string() }), ctx.body);
  const ch = challengeFor(ctx, challengeId);
  ch.otp = numericCode(6);
  ch.expiresAt = ctx.now + OTP_VALID_MS;
  ch.lastSentAt = ctx.now;
  sendMessage('sms', ch.mobile, otpSms(ch.otp));
  return { maskedMobile: maskMobile(ch.mobile) };
});

route('POST', '/console/auth/two-step', (ctx) => {
  const { challengeId, method, code } = validate(
    z.object({ challengeId: z.string(), method: z.enum(['totp', 'sms', 'backup']), code: z.string().min(1, 'Enter the code') }),
    ctx.body,
  );
  const ch = challengeFor(ctx, challengeId);
  const db = getDb();
  const person = db.people.find((p) => p.id === ch.personId);
  if (!person) throw notFound();
  lockCheck(person.id, ctx.now);
  let ok = false;
  if (method === 'totp') {
    ok = /^\d{6}$/.test(code) && !!person.authenticatorSecret && totpValid(person.authenticatorSecret, code, ctx.now);
  } else if (method === 'sms') {
    ok = ch.otp !== '' && ch.lastSentAt + OTP_VALID_MS >= ctx.now && ch.otp === code;
  } else {
    const normalized = code.trim();
    const idx = person.backupCodes?.indexOf(normalized) ?? -1;
    if (idx >= 0 && person.backupCodes) {
      person.backupCodes.splice(idx, 1);
      logEvent('console_backup_code_used', `${person.backupCodes.length} left`, person.id);
      ok = true;
    }
  }
  if (!ok) failTwoStep(person.id, ch, ctx.now);
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);
  const session = createSession(person, 'console', ctx, { twoStepDone: true });
  const first = db.assignments.find((a) => a.personId === person.id && a.kind === 'platform');
  if (first) session.activeWorkspaceId = first.id;
  return { token: session.token, session: buildSessionDto(session, person, ctx.now) };
});

/* ---------- First sign-in: authenticator setup (screen 19) ---------- */

route('POST', '/console/auth/setup/start', (ctx) => {
  const { challengeId } = validate(z.object({ challengeId: z.string() }), ctx.body);
  const ch = challengeFor(ctx, challengeId);
  const person = getDb().people.find((p) => p.id === ch.personId);
  if (!person) throw notFound();
  ch.pendingSecret = ch.pendingSecret ?? Array.from({ length: 16 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[Math.floor(Math.random() * 32)]).join('');
  const dto: AuthenticatorSetupDto = {
    secret: ch.pendingSecret,
    otpauthUrl: `otpauth://totp/Campusly:${encodeURIComponent(person.email ?? person.name)}?secret=${ch.pendingSecret}&issuer=Campusly`,
  };
  return dto;
});

route('POST', '/console/auth/setup/verify', (ctx) => {
  const { challengeId, code } = validate(z.object({ challengeId: z.string(), code: otpSchema }), ctx.body);
  const ch = challengeFor(ctx, challengeId);
  const person = getDb().people.find((p) => p.id === ch.personId);
  if (!person || !ch.pendingSecret) throw new HttpError(400, 'SETUP_NOT_STARTED', 'Start the setup again.');
  lockCheck(person.id, ctx.now);
  if (!totpValid(ch.pendingSecret, code, ctx.now)) failTwoStep(person.id, ch, ctx.now);
  person.authenticatorSecret = ch.pendingSecret;
  // 10 one-time backup codes, shown once. Generating new ones replaces all old codes (logged).
  person.backupCodes = Array.from({ length: 10 }, () => `${numericCode(4)}-${numericCode(4)}`);
  ch.stepOneDone = true;
  logEvent('console_authenticator_enrolled', '', person.id);
  const result: AuthenticatorVerifyResult = { backupCodes: [...person.backupCodes] };
  return result;
});

route('POST', '/console/auth/setup/complete', (ctx) => {
  const { challengeId } = validate(z.object({ challengeId: z.string() }), ctx.body);
  const ch = challengeFor(ctx, challengeId);
  if (!ch.stepOneDone) throw new HttpError(400, 'SETUP_NOT_DONE', 'Connect the authenticator app first.');
  const db = getDb();
  const person = db.people.find((p) => p.id === ch.personId);
  if (!person) throw notFound();
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);
  const session = createSession(person, 'console', ctx, { twoStepDone: true });
  const first = db.assignments.find((a) => a.personId === person.id && a.kind === 'platform');
  if (first) session.activeWorkspaceId = first.id;
  return { token: session.token, session: buildSessionDto(session, person, ctx.now) };
});
