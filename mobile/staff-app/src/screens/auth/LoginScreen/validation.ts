import { MOBILE_LENGTH } from '@/utils/Constants';

/** Indian mobile: 10 digits, starting with 6 to 9. Returns an error message or null. */
export const validateMobile = (mobile: string): string | null => {
  if (mobile.length === 0) return 'Enter your mobile number.';
  if (mobile.length !== MOBILE_LENGTH) return `Enter all ${MOBILE_LENGTH} digits.`;
  if (!/^[6-9]\d{9}$/.test(mobile)) return 'Enter a valid Indian mobile number.';
  return null;
};
