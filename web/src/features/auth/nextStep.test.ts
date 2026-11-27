import { describe, expect, it } from 'vitest';
import type { SessionDto, WorkspaceDto } from '@/api/dto/auth';
import { isReady, nextAuthPath } from './nextStep';

const ws = (over: Partial<WorkspaceDto> = {}): WorkspaceDto => ({
  id: 'w1',
  kind: 'school',
  roleKey: 'principal',
  roleLabel: 'Principal',
  organization: { id: 'o1', name: 'Demo Education Trust' },
  status: 'active',
  ...over,
});

const session = (over: Partial<SessionDto> = {}): SessionDto => ({
  sessionId: 's1',
  surface: 'school',
  user: { id: 'p1', name: 'Kiran Desai', initials: 'KD', mobileMasked: '+91 98xxx x0001', language: 'en' },
  workspaces: [ws()],
  activeWorkspaceId: 'w1',
  privacyNotice: { currentVersion: '1.0', acceptedVersion: '1.0', updatedOn: '2026-10-09' },
  parentConsent: { required: false, given: false },
  sharedNumber: null,
  twoStepDone: false,
  idleExpiresAt: '2026-10-18T00:00:00.000Z',
  ...over,
});

describe('nextAuthPath', () => {
  it('goes to sign in without a session', () => {
    expect(nextAuthPath(null)).toBe('/sign-in');
  });

  it('asks for the privacy notice first, also when the version changed', () => {
    expect(nextAuthPath(session({ privacyNotice: { currentVersion: '1.0', acceptedVersion: null, updatedOn: '' } }))).toBe('/privacy-notice');
    expect(nextAuthPath(session({ privacyNotice: { currentVersion: '1.1', acceptedVersion: '1.0', updatedOn: '' } }))).toBe('/privacy-notice');
  });

  it('asks who is using the app when one number is shared', () => {
    const shared = { profiles: [], chosenProfileId: null };
    expect(nextAuthPath(session({ sharedNumber: shared }))).toBe('/who-is-using');
    expect(nextAuthPath(session({ sharedNumber: { ...shared, chosenProfileId: 'x' } }))).toBe('/home');
  });

  it('asks for a workspace when none is active and at least one is usable', () => {
    expect(nextAuthPath(session({ activeWorkspaceId: null, workspaces: [ws(), ws({ id: 'w2' })] }))).toBe('/workspaces');
  });

  it('shows the paused screen when every workspace is paused', () => {
    expect(nextAuthPath(session({ activeWorkspaceId: null, workspaces: [ws({ status: 'paused' })] }))).toBe('/access-paused');
  });

  it('asks a parent for consent before the home page', () => {
    const parent = ws({ kind: 'parent', roleKey: 'parent' });
    expect(nextAuthPath(session({ workspaces: [parent] }))).toBe('/consent');
    expect(nextAuthPath(session({ workspaces: [parent], parentConsent: { required: true, given: true } }))).toBe('/home');
  });

  it('sends a workspace blocked for non-payment to the payment screen', () => {
    const blocked = ws({ billingBlock: { since: '2026-10-12T00:00:00.000Z', dataKeptUntil: '2027-10-12T00:00:00.000Z' } });
    expect(nextAuthPath(session({ workspaces: [blocked] }))).toBe('/payment-needed');
    expect(isReady(session({ workspaces: [blocked] }))).toBe(false);
  });

  it('keeps the console on its own path until the second step is done', () => {
    expect(nextAuthPath(session({ surface: 'console' }))).toBe('/console/sign-in');
    expect(nextAuthPath(session({ surface: 'console', twoStepDone: true }))).toBe('/console');
  });
});

describe('isReady', () => {
  it('is true only when nothing is pending', () => {
    expect(isReady(session())).toBe(true);
    expect(isReady(session({ activeWorkspaceId: null }))).toBe(false);
    expect(isReady(null)).toBe(false);
  });
});
