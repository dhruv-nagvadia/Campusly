import { describe, expect, it } from 'vitest';
import { emailSchema, mobileSchema, normalizeMobile, otpSchema, passwordProblems, passwordSchema } from './validation';

describe('validation', () => {
  it('normalises pasted mobiles', () => {
    expect(normalizeMobile('+91 98250 41234')).toBe('9825041234');
    expect(normalizeMobile('098250-41234')).toBe('9825041234');
  });

  it('accepts only 10-digit mobiles starting 6 to 9', () => {
    expect(mobileSchema.safeParse('98250 41234').success).toBe(true);
    expect(mobileSchema.safeParse('5825041234').success).toBe(false);
    expect(mobileSchema.safeParse('98250').success).toBe(false);
  });

  it('checks email and OTP shape', () => {
    expect(emailSchema.safeParse('kiran.desai@demo-school.example').success).toBe(true);
    expect(emailSchema.safeParse('kiran').success).toBe(false);
    expect(otpSchema.safeParse('123456').success).toBe(true);
    expect(otpSchema.safeParse('12345').success).toBe(false);
  });

  it('names the unmet password rule', () => {
    expect(passwordProblems('short1')).not.toHaveLength(0);
    expect(passwordProblems('onlyletters')).not.toHaveLength(0);
    expect(passwordProblems('Demo@12345')).toHaveLength(0);
    expect(passwordSchema.safeParse('12345678').success).toBe(false);
    expect(passwordSchema.safeParse('abcd1234').success).toBe(true);
  });
});
