import { OTP_LENGTH } from '@/utils/Constants';

export const validateOtp = (code: string): string | null => {
  if (code.length === 0) return 'Enter the code from the SMS.';
  if (code.length !== OTP_LENGTH) return `The code has ${OTP_LENGTH} digits.`;
  return null;
};
