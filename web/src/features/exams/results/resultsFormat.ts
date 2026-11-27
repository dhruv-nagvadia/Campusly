/**
 * Flow 15c-1 UI helpers of the staff results screens (c1, c3, c4, c6, c7, c8, c11, c12): short figures and dates. Pure; no calls. Paths and tabs are in `resultsUi.ts`,
 * sentences and rules in `@/domain/results`.
 */
import { istDay } from '@/domain/billing';

export { shortDate, stamp } from '../marks/marksGridUi';

/** "72.5%" with one decimal at most; a dash when there is no figure. */
export const pct = (n: number | null): string => (n === null ? '–' : `${Math.round(n * 10) / 10}%`);

/** "3 classes" / "1 class". */
export const countOf = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Today in school time, yyyy-mm-dd. */
export const todayIso = (): string => istDay(Date.now());

/** The day `n` days after an ISO day. */
export const addDaysIso = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The day an epoch moment falls on in school time. */
export const dayOfMoment = (at: number): string => istDay(at);
