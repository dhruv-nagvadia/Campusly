import { vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { PlanDto, PlannerDto, SyllabusDetailDto } from '@/api/dto/syllabus';
import { getDb, handleMockRequest } from '.';
import type { SyllabusRecord } from './db';

/** Shared helpers of the Flow 14c-1 test files: sign-in by OTP, calls, and finders for the demo data of Demo School Bopal. */

export type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

export const call = (method: string, url: string, token: string | undefined, body?: unknown, params?: Record<string, string>): Promise<Res> =>
  handleMockRequest({ method, url, body, ...(token ? { token } : {}), ...(params ? { params } : {}) });
export const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
export const code = (res: Res): string => ('error' in res ? res.error.data.code : 'OK');
export const status = (res: Res): number => ('error' in res ? res.error.status : 200);
export const fields = (res: Res): Record<string, string> => ('error' in res ? (res.error.data.fields ?? {}) : {});
export const details = (res: Res): Record<string, unknown> => ('error' in res ? (res.error.data.details ?? {}) : {});
export const message = (res: Res): string => ('error' in res ? res.error.data.message : '');
const lastSms = (): string => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = (): string => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

export async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
export const kiran = () => signIn('9825030001', school('principal'));
export const vice = () => signIn('9825030002', school('vice_principal'));
export const anjali = () => signIn('9825030006', school('coordinator')); // scope: Middle and Secondary 6-10
export const sunil = () => signIn('9825030005', school('section_head')); // scope: Primary 1-5
export const rohan = () => signIn('9825040001', school('administrative_officer'));
export const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
export const viewOnlyTrustee = () => signIn('9825020004', (w) => w.kind === 'trust');
/** Teacher by staff id ("BOP-0014"): the person's mobile is read from the database. */
export async function teacherOf(staffCode: string): Promise<string> {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === staffCode);
  const person = db.people.find((p) => p.id === staff?.personId);
  if (!person) throw new Error(`no staff ${staffCode}`);
  return signIn(person.mobile, school('teacher'));
}
export const isha = () => signIn('9825050001', school('teacher'));

export const SYL = '/schools/sch_bop/syllabus';
let seq = 0;
export const rid = (): string => `syl-test-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

export const planner = async (t: string, params: Record<string, string> = {}) => ok<PlannerDto>(await call('GET', `${SYL}/planner`, t, undefined, params));
export const syllabus = async (t: string, id: string) => ok<SyllabusDetailDto>(await call('GET', `${SYL}/syllabi/${id}`, t));
export const planUrl = (divisionId: string, subjectId: string): string => `${SYL}/divisions/${divisionId}/subjects/${subjectId}/plan`;
export const plan = async (t: string, divisionId: string, subjectId: string) => ok<PlanDto>(await call('GET', planUrl(divisionId, subjectId), t));

let knownYear = '';
/** The Current year of Demo School Bopal; a test that closes it still reaches it by the id seen first. */
export const currentYear = () => {
  const years = getDb().academicYears;
  const y = years.find((v) => v.schoolId === 'sch_bop' && v.status === 'current') ?? years.find((v) => v.id === knownYear)!;
  knownYear = y.id;
  return y;
};
export const classId = (key: string): string => getDb().classes.find((c) => c.schoolId === 'sch_bop' && c.key === key && c.yearId === currentYear().id)!.id;
export const subjectId = (codeOfSubject: string): string => getDb().subjects.find((s) => s.schoolId === 'sch_bop' && s.code === codeOfSubject)!.id;
export const sylOf = (classKey: string, subject: string): SyllabusRecord | undefined =>
  getDb().syllabi.find((s) => s.classId === classId(classKey) && s.subjectId === subjectId(subject) && s.stream === '');
export const divisionId = (classKey: string, name: string): string => getDb().divisions.find((d) => d.classId === classId(classKey) && d.name === name)!.id;
/** Staff id of the teacher allotted to a division-subject today, or undefined. */
export const teacherCodeOf = (classKey: string, name: string, subject: string): string | undefined => {
  const db = getDb();
  const day = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const alloc = db.subjectAllocations.find((r) => r.divisionId === divisionId(classKey, name) && r.subjectId === subjectId(subject) && r.from <= day && (!r.to || r.to >= day));
  return alloc?.staffId;
};
export const advance = (hours: number): void => {
  vi.setSystemTime(Date.now() + hours * 3_600_000);
};
