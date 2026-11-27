import { describe, expect, it } from 'vitest';
import { formatCountdown, formatDate, formatINR, formatMobile, formatRelative, groupCode, initialsOf, maskMobile } from './format';

describe('format', () => {
  it('formats mobiles', () => {
    expect(formatMobile('9825041234')).toBe('98250 41234');
    expect(maskMobile('9825041234')).toBe('+91 98xxx x1234');
    expect(maskMobile('+91 98250 41234')).toBe('+91 98xxx x1234');
  });

  it('formats dates the Indian way', () => {
    expect(formatDate(new Date(2026, 7, 14))).toBe('14 Aug 2026');
  });

  it('groups rupees in lakhs and crores', () => {
    expect(formatINR(1234567)).toBe('₹ 12,34,567');
  });

  it('takes initials from the name', () => {
    expect(initialsOf('Aarav Sharma')).toBe('AS');
    expect(initialsOf('Meera')).toBe('M');
    expect(initialsOf('  ')).toBe('?');
  });

  it('formats countdowns and codes', () => {
    expect(formatCountdown(95)).toBe('1:35');
    expect(formatCountdown(-3)).toBe('0:00');
    expect(groupCode('ABCDEFGH')).toBe('ABCD EFGH');
  });

  it('says how long ago', () => {
    const now = new Date(2026, 9, 17, 12, 0).getTime();
    expect(formatRelative(now - 30_000, now)).toBe('Just now');
    expect(formatRelative(now - 5 * 60_000, now)).toBe('5 minutes ago');
    expect(formatRelative(now - 3 * 3_600_000, now)).toBe('3 hours ago');
  });
});
