import type {
  ApplicationDto,
  ApplicationListDto,
  RegisterRequest,
  RegisterResultDto,
  SeatsDto,
  WaitlistDto,
} from '@/api/dto/admissions';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import { getDb, handleMockRequest } from '.';
import type { ApplicationRecord } from './db';
import { settingsOf } from './admissionService';

export type Res =
  | { data: unknown }
  | {
      error: {
        status: number;
        data: {
          code: string;
          message: string;
          fields?: Record<string, string>;
          details?: Record<string, unknown>;
        };
      };
    };

export const call = (
  method: string,
  url: string,
  token: string | null,
  body?: unknown,
  params?: Record<string, string>,
): Promise<Res> => handleMockRequest({ method, url, body, token, params });
export const ok = <T>(res: Res): T => {
  if ('error' in res)
    throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
export const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
export const status = (res: Res) => ('error' in res ? res.error.status : 200);
export const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
export const message = (res: Res) => ('error' in res ? res.error.data.message : '');
export const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
export const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

export async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(
    await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }),
  );
  const auth = ok<AuthResult>(
    await handleMockRequest({
      method: 'POST',
      url: '/auth/otp/verify',
      body: { challengeId: ch.challengeId, otp: lastOtp() },
    }),
  );
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id)
    ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

export const trust = (mobile: string) => signIn(mobile, (w) => w.kind === 'trust');
export const owner = () => trust('9825020001'); // Harish Patel
export const approver = () => trust('9825020003'); // Anil Kumar, Approver
export const viewOnly = () => trust('9825020004'); // Meena Shah, View only
export const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
export const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal');
export const coordinator = () => signIn('9825030006', (w) => w.roleKey === 'coordinator'); // Anjali Mehta, middle and secondary
export const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer'); // Rohan Patel
export const counsellor = () => signIn('9825040002', (w) => w.roleKey === 'counsellor'); // Neha Shah
export const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant'); // Rakesh Shah
export const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher');

export const BOP = '/schools/sch_bop';
export const ADM = `${BOP}/admissions`;
export const dateIn = (n: number) =>
  new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

export const seats = async (t: string) => ok<SeatsDto>(await call('GET', `${ADM}/seats`, t));
export const list = async (t: string, params: Record<string, string> = {}) =>
  ok<ApplicationListDto>(await call('GET', `${ADM}/applications`, t, undefined, params));
export const detail = async (t: string, id: string) =>
  ok<ApplicationDto>(await call('GET', `${ADM}/applications/${id}`, t));
export const act = (t: string, id: string, path: string, body: unknown = {}, method = 'POST') =>
  call(method, `${ADM}/applications/${id}/${path}`, t, body);
export const waitlist = async (t: string, classKey?: string) =>
  ok<WaitlistDto>(
    await call('GET', `${ADM}/waitlist`, t, undefined, classKey ? { classKey } : undefined),
  );

export const rec = (first: string): ApplicationRecord => {
  const a = getDb().applications.find((x) => x.firstName === first && x.schoolId === 'sch_bop');
  if (!a) throw new Error(`no application ${first}`);
  return a;
};
export const settings = () =>
  settingsOf(
    getDb(),
    getDb().schools.find((s) => s.id === 'sch_bop')!,
  );
export const cutoffYear = () => Number(settings().cutoffDate.slice(0, 4));
/** A date of birth that gives this age in whole years on the cut-off date. */
export const dobFor = (age: number) => `${cutoffYear() - age - 1}-08-12`;

export let mobileSeq = 9_760_000_000;
export function freshMobile(): string {
  const used = new Set([
    ...getDb().guardians.map((g) => g.mobile),
    ...getDb().applications.map((a) => a.mobile),
    ...getDb().enquiries.map((e) => e.mobile),
  ]);
  for (;;) {
    mobileSeq += 3;
    if (!used.has(String(mobileSeq))) return String(mobileSeq);
  }
}

export let nameSeq = 0;
export const kidName = () => {
  nameSeq++;
  return `Kid${String.fromCharCode(97 + (nameSeq % 26))}${String.fromCharCode(97 + Math.floor(nameSeq / 26))}`;
};

/** A valid desk registration into Jr KG (no interaction, no RTE), fee paid by UPI. */
export function regBody(extra: Partial<RegisterRequest> = {}): RegisterRequest {
  return {
    firstName: kidName(),
    lastName: 'Bhavsar',
    gender: 'female',
    dob: dobFor(4),
    classKey: 'jr_kg',
    father: { name: 'Jignesh Bhavsar', mobile: freshMobile(), occupation: 'Engineer' },
    address: {
      line1: '14 Sarjan Society',
      area: 'Bopal',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pin: '380058',
    },
    quota: 'general',
    fee: { mode: 'UPI', reference: 'UPI123456' },
    ...extra,
  };
}

export const register = (t: string, body: RegisterRequest) =>
  call('POST', `${ADM}/applications`, t, body);
export async function registered(
  t: string,
  extra: Partial<RegisterRequest> = {},
): Promise<{ id: string; number: string; first: string }> {
  const body = regBody(extra);
  const r = ok<RegisterResultDto>(await register(t, body));
  return { id: r.id, number: r.number, first: body.firstName };
}

/** Upload and verify every paper (as the Administrative Officer). */
export async function verifyAll(t: string, id: string): Promise<void> {
  const d = await detail(t, id);
  for (const doc of d.documents) {
    if (doc.status === 'missing' || doc.status === 'rejected')
      ok(await act(t, id, `documents/${doc.id}/upload`, { fileName: 'scan.pdf', size: 120_000 }));
    if (doc.status !== 'verified') ok(await act(t, id, `documents/${doc.id}/verify`));
  }
}

/** Papers verified, interaction held where it applies, sent to the Principal. */
export async function sendUp(t: string, id: string): Promise<void> {
  await verifyAll(t, id);
  const d = await detail(t, id);
  if (d.interaction.applies) {
    ok(
      await act(t, id, 'interaction', { date: dateIn(0), time: '10:30', mode: 'In person' }, 'PUT'),
    );
    ok(await act(t, id, 'interaction/result', { result: 'Suitable', remarks: 'Confident' }));
  }
  ok(await act(t, id, 'send-to-principal'));
}

export const approve = (t: string, id: string, days = 7, amount = 10_000) =>
  act(t, id, 'decision', { kind: 'approve', offer: { days, amount, language: 'English' } });
