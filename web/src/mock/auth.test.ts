import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, SessionDto } from '@/api/dto/auth';
import { DEMO_PASSWORD, getDb, handleMockRequest, setMockLatency, totpCode, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; details?: Record<string, unknown> } } };

const call = (method: string, url: string, body?: unknown, token?: string | null): Promise<Res> =>
  handleMockRequest({ method, url, body, token: token ?? null });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const lastOtp = () => {
  const sms = [...getDb().outbox].reverse().find((m) => m.channel === 'sms');
  return /^(\d{6})/.exec(sms?.body ?? '')?.[1] ?? '';
};

async function signInWithOtp(mobile: string): Promise<AuthResult> {
  const ch = ok<OtpChallengeDto>(await call('POST', '/auth/otp/request', { mobile }));
  return ok<AuthResult>(await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, otp: lastOtp() }));
}

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0);
});

describe('mobile + OTP', () => {
  it('signs a staff member in and lists their workspaces', async () => {
    const { token, session } = await signInWithOtp('9825030001'); // Kiran Desai
    expect(token).toBeTruthy();
    expect(session.user.name).toBe('Kiran Desai');
    expect(session.workspaces.length).toBeGreaterThanOrEqual(2);
    expect(session.privacyNotice.acceptedVersion).toBe('1.0');
  });

  it('asks a first-time user to accept the privacy notice', async () => {
    const { session } = await signInWithOtp('9825020002'); // Priya Nair, never signed in
    expect(session.privacyNotice.acceptedVersion).toBeNull();
    expect(session.privacyNotice.currentVersion).toBe('1.0');
  });

  it('answers an unknown number with NO_ACCOUNT', async () => {
    expect(code(await call('POST', '/auth/otp/request', { mobile: '9000000000' }))).toBe('NO_ACCOUNT');
  });

  it('rejects a malformed mobile with a field error', async () => {
    const res = await call('POST', '/auth/otp/request', { mobile: '123' });
    expect('error' in res && res.error.status).toBe(400);
  });

  it('blocks after five wrong codes', async () => {
    const ch = ok<OtpChallengeDto>(await call('POST', '/auth/otp/request', { mobile: '9825030001' }));
    const wrong = lastOtp() === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) expect(code(await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, otp: wrong }))).toBe('OTP_INVALID');
    expect(code(await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, otp: wrong }))).toBe('OTP_BLOCKED');
    // Even the right code is refused during the block.
    expect(code(await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, otp: lastOtp() }))).toBe('OTP_BLOCKED');
  });

  it('makes the caller wait before a resend', async () => {
    const ch = ok<OtpChallengeDto>(await call('POST', '/auth/otp/request', { mobile: '9825030001' }));
    expect(code(await call('POST', '/auth/otp/resend', { challengeId: ch.challengeId }))).toBe('RESEND_TOO_SOON');
  });
});

describe('email + password', () => {
  it('signs in with the demo password', async () => {
    const res = ok<AuthResult>(await call('POST', '/auth/email/sign-in', { email: 'kiran.desai@demo-school.example', password: DEMO_PASSWORD }));
    expect(res.session.user.name).toBe('Kiran Desai');
  });

  it('gives the same answer for a wrong password and an unknown email, then locks', async () => {
    const wrong = await call('POST', '/auth/email/sign-in', { email: 'kiran.desai@demo-school.example', password: 'nope-1234' });
    const unknown = await call('POST', '/auth/email/sign-in', { email: 'nobody@demo-school.example', password: 'nope-1234' });
    expect(wrong).toEqual(unknown);
    for (let i = 0; i < 3; i++) await call('POST', '/auth/email/sign-in', { email: 'kiran.desai@demo-school.example', password: 'nope-1234' });
    expect(code(await call('POST', '/auth/email/sign-in', { email: 'kiran.desai@demo-school.example', password: 'nope-1234' }))).toBe('ACCOUNT_LOCKED');
    expect(code(await call('POST', '/auth/email/sign-in', { email: 'kiran.desai@demo-school.example', password: DEMO_PASSWORD }))).toBe('ACCOUNT_LOCKED');
  });
});

describe('session', () => {
  it('needs a token and ends on sign out', async () => {
    expect(code(await call('GET', '/auth/session'))).toBe('UNAUTHORIZED');
    const { token } = await signInWithOtp('9825030001');
    expect(ok<SessionDto>(await call('GET', '/auth/session', undefined, token)).user.name).toBe('Kiran Desai');
    await call('POST', '/auth/sign-out', {}, token);
    expect(code(await call('GET', '/auth/session', undefined, token))).toBe('SESSION_ENDED');
  });

  it('refuses a paused workspace', async () => {
    const { token, session } = await signInWithOtp('9825080002'); // Hetal: one active, one suspended
    const paused = session.workspaces.find((w) => w.status === 'paused');
    expect(paused).toBeDefined();
    expect(code(await call('POST', '/auth/session/workspace', { workspaceId: paused?.id }, token))).toBe('ACCESS_PAUSED');
  });
});

describe('invites and password reset', () => {
  it('reports each invite state', async () => {
    const status = async (t: string) => ok<{ status: string }>(await call('GET', `/auth/invites/${t}`)).status;
    expect(await status('inv_valid')).toBe('valid');
    expect(await status('inv_expired')).toBe('expired');
    expect(await status('inv_revoked')).toBe('revoked');
    expect(await status('inv_accepted')).toBe('accepted');
  });

  it('resets a password once', async () => {
    expect(ok<{ valid: boolean }>(await call('GET', '/auth/password/reset/reset_valid')).valid).toBe(true);
    ok(await call('POST', '/auth/password/reset', { token: 'reset_valid', password: 'NewPass123' }));
    expect(code(await call('POST', '/auth/password/reset', { token: 'reset_valid', password: 'Another123' }))).toBe('RESET_LINK_INVALID');
    ok(await call('POST', '/auth/email/sign-in', { email: 'kiran.desai@demo-school.example', password: 'NewPass123' }));
  });
});

describe('platform console', () => {
  it('needs password, then an authenticator code', async () => {
    const ch = ok<{ challengeId: string; needsSetup: boolean }>(await call('POST', '/console/auth/sign-in', { email: 'nikhil.verma@campusly.example', password: DEMO_PASSWORD }));
    expect(ch.needsSetup).toBe(false);
    const secret = getDb().people.find((p) => p.id === 'per_nikhil')?.authenticatorSecret ?? '';
    expect(code(await call('POST', '/console/auth/two-step', { challengeId: ch.challengeId, method: 'totp', code: '000000' }))).toBe('CODE_INVALID');
    const res = ok<AuthResult>(await call('POST', '/console/auth/two-step', { challengeId: ch.challengeId, method: 'totp', code: totpCode(secret) }));
    expect(res.session.surface).toBe('console');
    expect(res.session.twoStepDone).toBe(true);
  });

  it('sends a school person nowhere near the console', async () => {
    expect(code(await call('POST', '/console/auth/sign-in', { email: 'kiran.desai@demo-school.example', password: DEMO_PASSWORD }))).toBe('WRONG_CREDENTIALS');
  });
});
