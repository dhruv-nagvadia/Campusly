/** Short unique id with a readable prefix, e.g. id('ses') -> "ses_k3j9x2ab". */
export function id(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

/** Numeric code of the given length, e.g. an OTP. */
export function numericCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) out += Math.floor(Math.random() * 10);
  return out;
}
