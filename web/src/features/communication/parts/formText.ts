import type { FormKind } from '@/api/dto/communicationForms';

export { dateText } from '@/domain/communicationForms';

/** Today as yyyy-mm-dd on this device. */
export function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A poll counts families, a consent form counts children (BR-29-07). */
export const unitOf = (kind: FormKind, n: number): string => (kind === 'poll' ? (n === 1 ? 'family' : 'families') : n === 1 ? 'child' : 'children');

const NUMBER = new Intl.NumberFormat('en-IN');
export const num = (n: number): string => NUMBER.format(n);

export const FORM_NAME: Record<FormKind, string> = { poll: 'poll', consent: 'consent form' };

/** The slip scan of a paper consent: PDF, JPG or PNG only (the demo keeps the name). */
export const SLIP_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'] as const;
