import { describe, expect, it } from 'vitest';
import {
  amountInWords,
  cancelBlock,
  cashLimitHit,
  CASH_LIMIT,
  chequeProblems,
  chequeStepError,
  dayDifference,
  orderLines,
  payAll,
  payUpTo,
  receiptNumber,
  referenceError,
  refundMax,
  shareCredit,
  spreadAmount,
  type OpenLine,
} from './collection';

const line = (id: string, over: Partial<OpenLine> = {}): OpenLine => ({ id, instalment: 1, opening: false, due: '2026-04-10', headOrder: 1, balance: 1000, ...over });

describe('allocation order', () => {
  const lines = [line('b', { instalment: 2, due: '2026-07-10' }), line('tui', { headOrder: 1 }), line('bus', { headOrder: 2 }), line('open', { opening: true, instalment: 0, due: '2026-04-01' })];

  it('puts the opening balance first, then due date, instalment and head order', () => {
    expect(orderLines(lines).map((l) => l.id)).toEqual(['open', 'tui', 'bus', 'b']);
  });

  it('pays everything with a balance', () => {
    expect(payAll([...lines, line('zero', { balance: 0 })]).map((p) => p.id)).toEqual(['open', 'tui', 'bus', 'b']);
  });

  it('collects up to an instalment and always includes the opening balance', () => {
    expect(payUpTo(lines, 1).map((p) => p.id)).toEqual(['open', 'tui', 'bus']);
    expect(payUpTo(lines, 2)).toHaveLength(4);
  });

  it('spreads a typed amount in order and part pays the last line', () => {
    const r = spreadAmount(lines, 2500);
    expect(r.pays).toEqual([
      { id: 'open', pay: 1000 },
      { id: 'tui', pay: 1000 },
      { id: 'bus', pay: 500 },
    ]);
    expect(r.left).toBe(0);
  });

  it('reports what could not be placed', () => {
    expect(spreadAmount([line('a', { balance: 300 })], 1000).left).toBe(700);
  });

  it('shares credit over the first lines', () => {
    const credit = shareCredit([{ id: 'a', pay: 600 }, { id: 'b', pay: 600 }], 900);
    expect(credit.get('a')).toBe(600);
    expect(credit.get('b')).toBe(300);
  });
});

describe('references and cheques', () => {
  it('needs none for cash', () => {
    expect(referenceError('Cash', '')).toBeUndefined();
  });
  it('needs a reference for every other mode', () => {
    expect(referenceError('UPI', '')).toBe('Enter the reference.');
    expect(referenceError('UPI', 'rahul@okbank')).toBeUndefined();
    expect(referenceError('UPI', 'rahul@')).toMatch(/UPI id/);
    expect(referenceError('UPI', '4012345678')).toBeUndefined();
    expect(referenceError('Card', '4321')).toBeUndefined();
    expect(referenceError('Card', '43')).toMatch(/last 4/);
    expect(referenceError('Bank transfer', 'NEFT123456')).toBeUndefined();
  });
  it('checks a cheque', () => {
    expect(chequeProblems({ number: '123456', bank: 'SBI', date: '2026-10-01' }, '2026-10-18')).toEqual({});
    expect(chequeProblems({ number: '12345', bank: '', date: '2026-10-19' }, '2026-10-18')).toEqual({ number: 'Cheque number is 6 digits.', bank: 'Enter the bank name.', date: 'Post-dated cheques are not accepted.' });
    expect(chequeProblems({ number: '123456', bank: 'SBI', date: '2026-07-01' }, '2026-10-18').date).toBe('This cheque is too old.');
    expect(chequeProblems({ number: '123456', bank: 'SBI', date: '2026-07-18' }, '2026-10-18')).toEqual({});
  });
  it('keeps the cheque steps in order', () => {
    expect(chequeStepError('Received', 'Deposited')).toBeNull();
    expect(chequeStepError('Received', 'Cleared')).toBe('Mark deposited first.');
    expect(chequeStepError('Deposited', 'Bounced')).toBeNull();
    expect(chequeStepError('Cleared', 'Bounced')).toBe('This cheque is already settled.');
  });
});

describe('cash limit', () => {
  it('refuses Rs 2,00,000 or more, counting earlier cash', () => {
    expect(cashLimitHit(0, CASH_LIMIT - 100)).toBe(false);
    expect(cashLimitHit(0, CASH_LIMIT)).toBe(true);
    expect(cashLimitHit(15_000_000, 5_000_000)).toBe(true);
  });
});

describe('numbers and words', () => {
  it('writes receipt numbers with a short year', () => {
    expect(receiptNumber('BOP', '2026-27', 123)).toBe('BOP/26/000123');
  });
  it('writes amounts in Indian words', () => {
    expect(amountInWords(1_750_000)).toBe('Rupees seventeen thousand five hundred only');
    expect(amountInWords(12_345_600)).toBe('Rupees one lakh twenty three thousand four hundred fifty six only');
    expect(amountInWords(100_000_000)).toBe('Rupees ten lakh only');
    expect(amountInWords(0)).toBe('Rupees zero only');
  });
});

describe('day close and refunds', () => {
  it('describes the difference', () => {
    expect(dayDifference(100_000, 100_000).label).toBe('Matches');
    expect(dayDifference(100_000, 80_000).label).toBe('Short Rs 200');
    expect(dayDifference(100_000, 110_000).label).toBe('Over Rs 100');
  });
  it('limits a refund to what is left', () => {
    expect(refundMax(500_000, 100_000)).toBe(400_000);
    expect(refundMax(100_000, 200_000)).toBe(0);
  });
  it('blocks cancel for the wrong status or mode', () => {
    expect(cancelBlock('Valid', 'Cash', false)).toBeNull();
    expect(cancelBlock('Cancelled', 'Cash', false)).toBe('Already cancelled.');
    expect(cancelBlock('Valid', 'Cheque', false)).toBe('Use the cheque or refund steps for this receipt.');
    expect(cancelBlock('Valid', 'UPI', true)).toBe('A refund is open on this receipt.');
  });
});
