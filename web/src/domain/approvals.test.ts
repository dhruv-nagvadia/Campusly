import { describe, expect, it } from 'vitest';
import {
  canAct,
  checkDecider,
  checkMatrixRow,
  DEFAULT_MATRIX,
  delegationActive,
  needsOtp,
  nextStatus,
  requestNo,
  routeBand,
  structureRoute,
  waitingState,
  workingDaysBetween,
  type DelegationFacts,
} from './approvals';

const rs = (n: number) => n * 100;
const concession = DEFAULT_MATRIX.find((r) => r.action === 'concession')!;

describe('matrix routing', () => {
  it('sends an amount equal to the band limit to the lower band', () => {
    expect(routeBand(concession.bands, rs(5000))).toBe('principal');
    expect(routeBand(concession.bands, rs(5001))).toBe('trustee');
    expect(routeBand(concession.bands, rs(1))).toBe('principal');
  });
  it('defaults to the Principal when there are no bands', () => {
    expect(routeBand([], rs(100))).toBe('principal');
  });
  it('routes a refund of any amount to a Trustee', () => {
    const refund = DEFAULT_MATRIX.find((r) => r.action === 'refund')!;
    expect(routeBand(refund.bands, rs(1))).toBe('trustee');
  });
});

describe('OTP limit', () => {
  it('needs an OTP only above the limit, and always when the limit is 0', () => {
    expect(needsOtp(rs(10_000), rs(10_000))).toBe(false);
    expect(needsOtp(rs(10_000), rs(10_001))).toBe(true);
    expect(needsOtp(0, rs(1))).toBe(true);
  });
});

describe('structure route', () => {
  it('is Principal then Trustee, or Trustee only when the Principal prepared it', () => {
    expect(structureRoute(false)).toEqual(['principal', 'trustee']);
    expect(structureRoute(true)).toEqual(['trustee']);
  });
});

describe('matrix row checks', () => {
  it('rejects bands that do not increase and amounts that are not whole rupees', () => {
    const bad = checkMatrixRow({ action: 'x', otpAbove: 0, bands: [{ upTo: rs(5000), role: 'principal' }, { upTo: rs(4000), role: 'trustee' }] });
    expect(bad[0]?.message).toBe('Must be more than the band before.');
    const frac = checkMatrixRow({ action: 'x', otpAbove: 150, bands: [{ upTo: null, role: 'principal' }] });
    expect(frac[0]?.field).toBe('otpAbove');
  });
  it('accepts every default row', () => {
    for (const row of DEFAULT_MATRIX) expect(checkMatrixRow(row)).toEqual([]);
  });
});

describe('request states', () => {
  it('walks the state machine', () => {
    expect(canAct('Pending', 'Approved')).toBe(true);
    expect(canAct('Approved', 'Rejected')).toBe(false);
    expect(canAct('Info requested', 'Approved')).toBe(false);
    expect(nextStatus('Asked for information', 'Pending')).toBe('Info requested');
    expect(nextStatus('Replied', 'Info requested')).toBe('Pending');
  });
  it('numbers requests', () => {
    expect(requestNo(7)).toBe('REQ-0007');
    expect(requestNo(1047)).toBe('REQ-1047');
  });
});

describe('who may decide', () => {
  const none = { isPrincipalOfSchool: false, isViceOfSchool: false };
  const vpDelegation: DelegationFacts = { fromId: 'principal1', toId: 'vp1', role: 'principal', until: '2026-10-20', enabled: true };

  it('never lets the maker decide, even as an Owner', () => {
    const r = checkDecider({ personId: 'm', ...none, trusteeLevel: 'Owner' }, { makerId: 'm', approverRole: 'trustee' }, [], '2026-10-18');
    expect(r.ok).toBe(false);
  });
  it('lets Owner and Approver trustees decide at both levels, not Full access or View only', () => {
    const req = { makerId: 'acc', approverRole: 'principal' as const };
    expect(checkDecider({ personId: 't', ...none, trusteeLevel: 'Approver' }, req, [], '2026-10-18').ok).toBe(true);
    expect(checkDecider({ personId: 't', ...none, trusteeLevel: 'Full access' }, req, [], '2026-10-18').ok).toBe(false);
    expect(checkDecider({ personId: 't', ...none, trusteeLevel: 'View only' }, { makerId: 'acc', approverRole: 'trustee' }, [], '2026-10-18').ok).toBe(false);
  });
  it('keeps a principal away from trustee-level requests', () => {
    const r = checkDecider({ personId: 'p', isPrincipalOfSchool: true, isViceOfSchool: false }, { makerId: 'acc', approverRole: 'trustee' }, [], '2026-10-18');
    expect(r.ok).toBe(false);
  });
  it('lets a Vice Principal decide only while the delegation is active, and records the delegate', () => {
    const vp = { personId: 'vp1', isPrincipalOfSchool: false, isViceOfSchool: true };
    const req = { makerId: 'acc', approverRole: 'principal' as const };
    expect(checkDecider(vp, req, [vpDelegation], '2026-10-20')).toEqual({ ok: true, asDelegate: true, onBehalfOf: 'principal1' });
    expect(checkDecider(vp, req, [vpDelegation], '2026-10-21').ok).toBe(false);
    expect(checkDecider(vp, req, [{ ...vpDelegation, enabled: false }], '2026-10-19').ok).toBe(false);
  });
  it('refuses a delegate when the delegating person made the request', () => {
    const vp = { personId: 'vp1', isPrincipalOfSchool: false, isViceOfSchool: true };
    expect(checkDecider(vp, { makerId: 'principal1', approverRole: 'principal' }, [vpDelegation], '2026-10-19').ok).toBe(false);
  });
  it('ends a delegation the day after its Until date', () => {
    expect(delegationActive(vpDelegation, '2026-10-20')).toBe(true);
    expect(delegationActive(vpDelegation, '2026-10-21')).toBe(false);
  });
});

describe('reminders', () => {
  const day = 86_400_000;
  // 2026-10-19 is a Monday.
  const monday = new Date(2026, 9, 19, 10).getTime();
  it('counts working days without Sundays', () => {
    expect(workingDaysBetween(monday, monday + 2 * day)).toBe(2);
    expect(workingDaysBetween(new Date(2026, 9, 24, 10).getTime(), new Date(2026, 9, 26, 10).getTime())).toBe(1);
  });
  it('reminds after 2 working days and is overdue after 7 days', () => {
    expect(waitingState('Pending', monday, monday + day)).toBe('ok');
    expect(waitingState('Pending', monday, monday + 2 * day)).toBe('reminder');
    expect(waitingState('Pending', monday, monday + 7 * day)).toBe('overdue');
    expect(waitingState('Approved', monday, monday + 30 * day)).toBe('ok');
  });
});
