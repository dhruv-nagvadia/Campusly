import { CONSENT_OPTIONS, FORM_LIMITS, type ConsentAnswer, type ConsentGroup, type FormKind } from '@/api/dto/communicationForms';
import { IST_MS, extensionOf, timeText } from './communication';

/**
 * Flow 14a-2 rules of polls and consent forms: pure functions shared by the screens and the mock server.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (sections 3.4, 4 R27 to R29, 20).
 * Dates are `yyyy-mm-dd`, moments are epoch milliseconds, all in school local time (IST).
 */

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const isForm = (kind: string): kind is FormKind => kind === 'poll' || kind === 'consent';
export const isConsentAnswer = (v: unknown): v is ConsentAnswer => v === 'consent' || v === 'no_consent';

/* ---------- dates ---------- */

const isIsoDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** The day (yyyy-mm-dd) of a moment, in school time. */
export const dayOfMoment = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);

export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** "14 Oct 2026". */
export const dateText = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''} ${iso.slice(0, 4)}`;
/** "14 Oct 2026, 18:42". */
export const dateTimeText = (at: number): string => `${dateText(dayOfMoment(at))}, ${timeText(at)}`;

/* ---------- closing (R27, R28, E: 23:59) ---------- */

/** The last moment answers are taken: 23:59:59 of the closing date. The first moment that is closed is `closeMoment`. */
export const closeMoment = (closesOn: string): number => Date.parse(`${closesOn}T00:00:00+05:30`) + DAY_MS - 1000;

/** When the form closed (or closes at the end of its date): the early closing moment, the end of the date once it has passed, else null. */
export function formClosedAt(form: { closesOn: string; closedAt: number | null }, now: number): number | null {
  if (form.closedAt !== null) return form.closedAt;
  const end = closeMoment(form.closesOn);
  return now >= end ? end : null;
}
export const isFormClosed = (form: { closesOn: string; closedAt: number | null }, now: number): boolean => formClosedAt(form, now) !== null;

/** The day the form really closed: its date, or the day it was closed early. */
export function effectiveCloseDay(form: { closesOn: string; closedAt: number | null }): string {
  if (form.closedAt !== null && form.closedAt < closeMoment(form.closesOn)) return dayOfMoment(form.closedAt);
  return form.closesOn;
}

/** The last date the office may still record a paper slip: 7 days after closing (Q13). */
export const paperUntil = (form: { closesOn: string; closedAt: number | null }): string => addDays(effectiveCloseDay(form), FORM_LIMITS.paperDaysAfterClose);

/* ---------- limits and field checks (R3) ---------- */

export const FORM_MSG = {
  optionsFew: 'Give at least two options',
  optionsMany: `Use at most ${FORM_LIMITS.optionsMax} options`,
  optionLong: `An option can have at most ${FORM_LIMITS.optionMaxChars} characters`,
  optionsSame: 'Each option must be different',
  closeNone: 'Pick a closing date',
  closePast: 'The closing date cannot be in the past',
  closeOutside: 'The closing date must be inside this academic year',
  kindNotAllowedPoll: 'Only the Principal, Vice Principal and Administrative Officer can send a poll.',
  kindNotAllowedConsent: 'Only the Principal, Vice Principal, Administrative Officer and Coordinator can send a consent form.',
  parentsOnly: 'Polls and consent forms go to parents only.',
  notForm: 'This circular is not a poll or a consent form.',
  withdrawn: 'This circular was withdrawn.',
  pollClosed: 'This poll is closed.',
  formClosed: 'This form is closed.',
  alreadyClosed: 'This form is already closed.',
  chooseOption: 'Choose one of the options',
  chooseConsent: 'Choose I give consent or I do not give consent',
  oneAnswer: 'Send one answer for the family',
  noAnswers: 'Choose an answer',
  saved: 'Saved. You can change it until the school closes the form.',
  scanMissing: 'Write the file name of the signed slip',
  scanType: 'Only PDF, JPG or PNG files are allowed.',
  receivedNone: 'Pick the date written on the slip',
  receivedEarly: 'The slip date cannot be before the form was sent',
  receivedLate: 'The slip date cannot be in the future',
  windowOver: `The ${FORM_LIMITS.paperDaysAfterClose} days after closing are over.`,
  pollNoPaper: 'A poll has no paper slips.',
  paperRole: 'Only the Administrative Officer, the Principal, the Vice Principal and the sender can record a paper consent.',
  closeRole: 'Your role cannot close this form.',
  noConsentList: 'A poll has no consent list.',
} as const;

export const closedTextOf = (kind: FormKind): string => (kind === 'poll' ? FORM_MSG.pollClosed : FORM_MSG.formClosed);

/** Poll options: blanks are dropped, 2 to 8 remain, each 1 to 60 characters, no two the same ignoring case. */
export function checkOptions(raw: unknown): { options: string[]; error: string | null } {
  const list = Array.isArray(raw) ? raw.map((v) => (typeof v === 'string' ? v.trim() : '')).filter((v) => v !== '') : [];
  if (list.length < FORM_LIMITS.optionsMin) return { options: list, error: FORM_MSG.optionsFew };
  if (list.length > FORM_LIMITS.optionsMax) return { options: list, error: FORM_MSG.optionsMany };
  if (list.some((v) => v.length > FORM_LIMITS.optionMaxChars)) return { options: list, error: FORM_MSG.optionLong };
  if (new Set(list.map((v) => v.toLowerCase())).size !== list.length) return { options: list, error: FORM_MSG.optionsSame };
  return { options: list, error: null };
}

/** The closing date: today or later, inside the academic year. */
export function checkCloseOn(v: unknown, today: string, yearStart: string, yearEnd: string): string | null {
  if (!isIsoDate(v)) return FORM_MSG.closeNone;
  if (v < today) return FORM_MSG.closePast;
  if (v < yearStart || v > yearEnd) return FORM_MSG.closeOutside;
  return null;
}

/* ---------- figures ---------- */

/** Whole percent of the families that answered, cut down; 0 when nobody answered (bars may not add to 100). */
export const pollPercent = (count: number, responded: number): number => (responded <= 0 ? 0 : Math.floor((count * 100) / responded));

export function respondedText(kind: FormKind, responded: number, total: number): string {
  if (kind === 'poll') return `${responded} of ${total} ${total === 1 ? 'family' : 'families'} responded`;
  return `${responded} of ${total} ${total === 1 ? 'child' : 'children'} answered`;
}

/** The group of a consent answer; a child with no answer counts as no consent at closing (BR-29-07) but is shown apart. */
export const consentGroupOf = (answer: string | null): ConsentGroup => (answer === 'consent' ? 'consent' : answer === 'no_consent' ? 'no_consent' : 'no_answer');
export const CONSENT_GROUP_LABELS: Record<ConsentGroup, string> = { consent: 'Consent given', no_consent: 'Consent not given', no_answer: 'No answer' };

export const consentLabel = (answer: string): string => CONSENT_OPTIONS.find((o) => o.value === answer)?.label ?? answer;
export const answerTextOf = (kind: FormKind, answer: string): string => (kind === 'consent' ? consentLabel(answer) : answer);

/** "Nirav Sharma (father)". */
export const guardianLabel = (name: string, relation: string): string => (relation ? `${name} (${relation.toLowerCase()})` : name);

/* ---------- the parent's answer ---------- */

export const changeNote = (closesOn: string): string => `You can change your answer until ${dateText(closesOn)}.`;

/** The poll option a parent picked, ignoring case and spaces; null when it is not one of the options. */
export function pickOption(options: readonly string[], answer: unknown): string | null {
  if (typeof answer !== 'string') return null;
  const t = answer.trim().toLowerCase();
  return options.find((o) => o.toLowerCase() === t) ?? null;
}

/* ---------- paper slips (a14b) ---------- */

const SCAN_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];
export interface ScanProblem {
  code: 'VALIDATION_ERROR' | 'FILE_INVALID';
  message: string;
}
export function checkScan(name: unknown): ScanProblem | null {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n) return { code: 'VALIDATION_ERROR', message: FORM_MSG.scanMissing };
  if (n.length > FORM_LIMITS.scanNameMax) return { code: 'VALIDATION_ERROR', message: `Use at most ${FORM_LIMITS.scanNameMax} characters.` };
  if (!SCAN_EXTENSIONS.includes(extensionOf(n))) return { code: 'FILE_INVALID', message: FORM_MSG.scanType };
  return null;
}

/** The date written on the slip: between the day the form was sent and today. */
export function checkReceivedOn(v: unknown, min: string, max: string): string | null {
  if (!isIsoDate(v)) return FORM_MSG.receivedNone;
  if (v < min) return FORM_MSG.receivedEarly;
  if (v > max) return FORM_MSG.receivedLate;
  return null;
}

export const paperMessage = (studentName: string, answer: ConsentAnswer): string => `Recorded by office: ${studentName}, ${answer === 'consent' ? 'consent' : 'no consent'}.`;

/* ---------- texts (section 7) ---------- */

/** The WhatsApp text of a poll or consent form; the link is added after it. The SMS stays the fixed circular text. */
export const formWhatsappText = (kind: FormKind, title: string, closesOn: string): string =>
  kind === 'consent' ? `Consent needed: ${title}. Please answer in the app by ${dateText(closesOn)}.` : `Your answer is needed: ${title}.`;

export const closeMessage = (kind: FormKind): string => `The ${kind === 'poll' ? 'poll' : 'consent form'} is closed. Parents can no longer answer.`;

/* ---------- CSV ---------- */

export const csvCell = (v: string): string => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const csvLine = (cells: readonly string[]): string => cells.map(csvCell).join(',');
