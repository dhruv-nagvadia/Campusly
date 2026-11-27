import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto } from '@/api/dto/auth';
import type { CreateOrganizationResult, DraftDto, OnboardingData, SignupVerifyResult } from '@/api/dto/onboarding';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, body?: unknown, token?: string | null, params?: Record<string, unknown>): Promise<Res> =>
  handleMockRequest({ method, url, body, token: token ?? null, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
/** The outbox lists the newest message first. */
const lastOtp = () => {
  const sms = getDb().outbox.find((m) => m.channel === 'sms');
  return /^(\d{6})/.exec(sms?.body ?? '')?.[1] ?? '';
};

/** Verify a number the way the wizard does and return the verified-number result. */
async function verifyNumber(mobile: string): Promise<SignupVerifyResult> {
  const ch = ok<OtpChallengeDto>(await call('POST', '/onboarding/otp/request', { mobile }));
  return ok<SignupVerifyResult>(await call('POST', '/onboarding/otp/verify', { challengeId: ch.challengeId, otp: lastOtp() }));
}

const DATA: OnboardingData = {
  trustName: 'Sample Shiksha Trust',
  city: 'Rajkot',
  pan: 'AABTS1234M',
  ownerName: 'Mansi Dave',
  ownerEmail: 'mansi.dave@sample-trust.example',
};

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0);
});

describe('verify the number', () => {
  it('gives a new number a token and no draft', async () => {
    const res = await verifyNumber('9876500001');
    expect(res.token).toBeTruthy();
    expect(res.draft).toBeNull();
    expect(res.draftExpired).toBe(false);
    expect(res.maskedMobile).toContain('x');
  });

  it('sends a number that already has a workspace to sign in', async () => {
    expect(code(await call('POST', '/onboarding/otp/request', { mobile: '9825030001' }))).toBe('HAS_WORKSPACE');
  });

  it('returns the saved draft for the verified number', async () => {
    const res = await verifyNumber('9825090001');
    expect(res.draft?.step).toBe(3);
    expect(res.draft?.data.trustName).toBeTruthy();
  });

  it('removes a draft older than one year and says so', async () => {
    const res = await verifyNumber('9825090002');
    expect(res.draft).toBeNull();
    expect(res.draftExpired).toBe(true);
    expect(getDb().drafts.some((d) => d.mobile === '9825090002')).toBe(false);
  });
});

describe('draft', () => {
  it('needs the verified-number token', async () => {
    expect(code(await call('GET', '/onboarding/draft'))).toBe('SIGNUP_ENDED');
    expect(code(await call('PUT', '/onboarding/draft', { step: 2, data: {} }, 'sgn_nope'))).toBe('SIGNUP_ENDED');
  });

  it('saves, reads and deletes', async () => {
    const { token } = await verifyNumber('9876500002');
    ok<DraftDto>(await call('PUT', '/onboarding/draft', { step: 2, data: { trustName: 'Sample Shiksha Trust', city: 'Rajkot' } }, token));
    const saved = ok<DraftDto | null>(await call('GET', '/onboarding/draft', undefined, token));
    expect(saved?.step).toBe(2);
    expect(saved?.data.city).toBe('Rajkot');
    ok(await call('DELETE', '/onboarding/draft', undefined, token));
    expect(ok<DraftDto | null>(await call('GET', '/onboarding/draft', undefined, token))).toBeNull();
  });
});

describe('checks', () => {
  it('allows one free trial per PAN', async () => {
    const check = (pan: string) => call('GET', '/onboarding/trial-check', undefined, null, { pan });
    expect(ok<{ eligible: boolean }>(await check('ABCTE1234F')).eligible).toBe(false);
    expect(ok<{ eligible: boolean; trialDays: number }>(await check('AABTS1234M'))).toEqual({ eligible: true, trialDays: 14 });
    expect(code(await check('bad'))).toBe('VALIDATION_ERROR');
  });

  it('warns about the same name in the same city only', async () => {
    const q = (name: string, city: string) => call('GET', '/onboarding/check-name', undefined, null, { name, city });
    expect(ok<{ exists: boolean }>(await q('demo education trust', 'Ahmedabad')).exists).toBe(true);
    expect(ok<{ exists: boolean }>(await q('Demo Education Trust', 'Surat')).exists).toBe(false);
  });
});

describe('create the organization', () => {
  it('creates the workspace with no plan and no price, and signs the owner in', async () => {
    const { token } = await verifyNumber('9876500003');
    const res = ok<CreateOrganizationResult>(await call('POST', '/onboarding/organizations', { data: DATA, acceptedTerms: true }, token));
    // The free trial is kept for the first school; nothing runs or is charged at sign-up.
    expect(res.organization).toEqual({ name: 'Sample Shiksha Trust', trialAvailable: true, trialDays: 14 });
    expect(getDb().subscriptions.some((s) => s.orgId === getDb().orgs.find((o) => o.name === 'Sample Shiksha Trust')?.id)).toBe(false);
    const ws = res.session.workspaces[0];
    expect(ws?.roleKey).toBe('trustee');
    expect(ws?.level).toBe('Owner');
    expect(ws?.billingBlock).toBeUndefined();
    expect(res.session.privacyNotice.acceptedVersion).toBe(res.session.privacyNotice.currentVersion);
    // The verified-number token and the draft are used up.
    expect(code(await call('GET', '/onboarding/draft', undefined, token))).toBe('SIGNUP_ENDED');
    // The new owner can sign in again by mobile.
    expect(code(await call('POST', '/auth/otp/request', { mobile: '9876500003' }))).toBe('OK');
  });

  it('keeps no trial for a PAN used before', async () => {
    const { token } = await verifyNumber('9876500004');
    const res = ok<CreateOrganizationResult>(
      await call('POST', '/onboarding/organizations', { data: { ...DATA, pan: 'ABCTE1234F', ownerEmail: 'other.owner@sample-trust.example' }, acceptedTerms: true }, token),
    );
    expect(res.organization.trialAvailable).toBe(false);
  });

  it('needs the terms ticked', async () => {
    const { token } = await verifyNumber('9876500005');
    expect(code(await call('POST', '/onboarding/organizations', { data: DATA, acceptedTerms: false }, token))).toBe('TERMS_REQUIRED');
  });

  it('refuses an email that belongs to another account', async () => {
    const { token } = await verifyNumber('9876500006');
    const res = await call('POST', '/onboarding/organizations', { data: { ...DATA, ownerEmail: 'kiran.desai@demo-school.example' }, acceptedTerms: true }, token);
    expect(code(res)).toBe('EMAIL_IN_USE');
    expect('error' in res && res.error.data.fields?.ownerEmail).toBeTruthy();
  });

  it('validates the data again on the server', async () => {
    const { token } = await verifyNumber('9876500007');
    const res = await call('POST', '/onboarding/organizations', { data: { ...DATA, pan: 'BAD' }, acceptedTerms: true }, token);
    expect(code(res)).toBe('VALIDATION_ERROR');
  });
});

describe('blocked until payment', () => {
  it('blocks only the school whose trial ended, not the Trust, and lets only an owner ask for an export', async () => {
    const signIn = async (mobile: string) => {
      const ch = ok<OtpChallengeDto>(await call('POST', '/auth/otp/request', { mobile }));
      return ok<AuthResult>(await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, otp: lastOtp() }));
    };
    const owner = await signIn('9825080004'); // Jaydeep Bhatt, Owner of Example Group of Schools
    expect(owner.session.workspaces[0]?.billingBlock).toBeUndefined();
    expect(ok<{ requestedAt: string }>(await call('POST', '/billing/data-export', undefined, owner.token)).requestedAt).toBeTruthy();

    const principal = await signIn('9825080005'); // Kavita Rao, Principal of Example Public School
    expect(principal.session.workspaces[0]?.billingBlock?.dataKeptUntil).toBeTruthy();
    expect(code(await call('POST', '/billing/data-export', undefined, principal.token))).toBe('OWNER_ONLY');
  });
});
