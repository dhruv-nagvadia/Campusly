import type { ApproverRule, CircularChannel, CommunicationRulesDto, SenderRoleKey, StepKey } from '@/api/dto/communication';
import { DEFAULT_CHAT_RULES, checkChatRules, chatRulesLines } from './chat';

/**
 * Flow 14a-1 rules of circulars, delivery steps and message credits: pure functions shared by the screens and the mock server.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (sections 3, 4 and 7). All times are school local time (IST).
 */

/* ---------- limits and defaults ---------- */

export const TITLE_MAX = 120;
export const BODY_MAX = 4000;
export const REASON_MIN = 5;
export const REASON_MAX = 300;
/** Types and the limit of an attachment (the demo keeps the name and the size only). */
export const FILE_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx'] as const;
export const MB = 1024 * 1024;

export const SENDER_ROLES: readonly SenderRoleKey[] = ['principal', 'vice_principal', 'administrative_officer', 'coordinator'];
export const EMERGENCY_ROLE_CHOICES: readonly SenderRoleKey[] = ['principal', 'vice_principal', 'administrative_officer'];
export const SENDER_ROLE_LABELS: Record<SenderRoleKey, string> = {
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  administrative_officer: 'Administrative Officer',
  coordinator: 'Coordinator',
};
export const APPROVER_RULES: readonly ApproverRule[] = ['coordinator', 'principal', 'either'];

export const DEFAULT_RULES: CommunicationRulesDto = {
  quietFrom: '21:00',
  quietTo: '07:00',
  parentsCanChat: true,
  chatWith: 'all_teachers',
  ...DEFAULT_CHAT_RULES,
  wholeSchoolRoles: ['principal', 'vice_principal', 'administrative_officer'],
  emergencyRoles: ['principal', 'vice_principal'],
  teacherApproval: true,
  approver: 'coordinator',
  waitMinutes: 30,
  maxReminders: 2,
  reminderGapHours: 24,
  maxAttachments: 5,
  maxFileMb: 10,
  studentFromClass: 6,
};

/** Credits the demo plan gives (the 1,000-student plan perk) and the level at which the balance is called low. */
export const PLAN_CREDITS = 2000;
export const CREDITS_WARN_AT = 200;

/* ---------- rules ---------- */

export const isHHMM = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const toMinutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const inRange = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;
const wholeNumber = (lo: number, hi: number): string => `Enter a whole number from ${lo} to ${hi}.`;

/** Field messages for a rules form, keyed by field name; empty when the rules are valid. */
export function checkRules(r: Partial<Record<keyof CommunicationRulesDto, unknown>>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isHHMM(r.quietFrom)) out.quietFrom = 'Enter a time like 21:00.';
  if (!isHHMM(r.quietTo)) out.quietTo = 'Enter a time like 07:00.';
  if (isHHMM(r.quietFrom) && isHHMM(r.quietTo) && r.quietFrom === r.quietTo) out.quietTo = 'Quiet hours need two different times.';
  if (typeof r.parentsCanChat !== 'boolean') out.parentsCanChat = 'Choose On or Off.';
  if (r.chatWith !== 'class_teacher' && r.chatWith !== 'all_teachers') out.chatWith = 'Choose who parents may chat with.';
  const roles = (v: unknown, allowed: readonly SenderRoleKey[]): boolean => Array.isArray(v) && v.every((x) => (allowed as readonly unknown[]).includes(x));
  if (!roles(r.wholeSchoolRoles, SENDER_ROLES)) out.wholeSchoolRoles = 'Choose from Principal, Vice Principal, Administrative Officer and Coordinator.';
  if (!roles(r.emergencyRoles, EMERGENCY_ROLE_CHOICES)) out.emergencyRoles = 'Choose from Principal, Vice Principal and Administrative Officer.';
  if (typeof r.teacherApproval !== 'boolean') out.teacherApproval = 'Choose On or Off.';
  if (!(APPROVER_RULES as readonly unknown[]).includes(r.approver)) out.approver = 'Choose the Coordinator, the Principal or either.';
  if (!inRange(r.waitMinutes, 5, 240)) out.waitMinutes = wholeNumber(5, 240);
  if (!inRange(r.maxReminders, 1, 5)) out.maxReminders = wholeNumber(1, 5);
  if (!inRange(r.reminderGapHours, 1, 72)) out.reminderGapHours = wholeNumber(1, 72);
  if (!inRange(r.maxAttachments, 1, 5)) out.maxAttachments = wholeNumber(1, 5);
  if (!inRange(r.maxFileMb, 1, 10)) out.maxFileMb = wholeNumber(1, 10);
  if (!inRange(r.studentFromClass, 1, 12)) out.studentFromClass = wholeNumber(1, 12);
  Object.assign(out, checkChatRules(r));
  return out;
}

/** Plain-language lines that follow from the saved values (the "In short" card). */
export function rulesPreview(r: CommunicationRulesDto): string[] {
  const roleText = (list: readonly SenderRoleKey[]): string => (list.length === 0 ? 'nobody' : list.map((k) => SENDER_ROLE_LABELS[k]).join(', '));
  const sentAt = '22:00';
  const lines = [
    `A circular sent at ${sentAt} shows in the app at once. WhatsApp, SMS and email wait until ${r.quietTo}.`,
    `Parents who have not read it get WhatsApp after ${r.waitMinutes} minutes, and SMS if WhatsApp cannot be delivered.`,
    `Sending to all parents: ${roleText(r.wholeSchoolRoles)}. Emergency: ${roleText(r.emergencyRoles)}.`,
    r.teacherApproval ? `A teacher's circular goes to ${r.approver === 'principal' ? 'the Principal' : r.approver === 'either' ? 'the Coordinator or the Principal' : 'the Coordinator of the class (the Principal when there is none)'} before parents see it.` : "A teacher's circular goes to parents at once, for the teacher's own divisions only.",
    `A reminder can go to families who have not read, at most ${r.maxReminders} per circular and ${r.reminderGapHours} hours apart.`,
    `Up to ${r.maxAttachments} files of ${r.maxFileMb} MB each. Students of Class ${r.studentFromClass} and above see school notices on their own login.`,
    ...chatRulesLines(r),
  ];
  return lines;
}

/* ---------- quiet hours ---------- */

export const IST_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

/** Minute of the school day (0 to 1439) of a moment. */
export const minuteOfDay = (at: number): number => Math.floor((((at + IST_MS) % DAY_MS) + DAY_MS) % DAY_MS / MIN_MS);
export const istDayStart = (at: number): number => Math.floor((at + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
export const timeText = (at: number): string => {
  const m = minuteOfDay(at);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** 21:00 is inside, 07:00 is outside (the first minute counts, the last does not). Quiet hours may cross midnight. */
export function inQuietHours(minute: number, from: string, to: string): boolean {
  const f = toMinutes(from);
  const t = toMinutes(to);
  if (f === t) return false;
  return f < t ? minute >= f && minute < t : minute >= f || minute < t;
}

/** When quiet hours end after a moment inside them; null when the moment is outside quiet hours. */
export function quietEndAfter(at: number, from: string, to: string): number | null {
  if (!inQuietHours(minuteOfDay(at), from, to)) return null;
  const end = istDayStart(at) + toMinutes(to) * MIN_MS;
  return end > at ? end : end + DAY_MS;
}

/* ---------- delivery steps (R10 to R13) ---------- */

export interface PlannedStep {
  key: StepKey;
  dueAt: number;
  /** The due time was moved to the end of quiet hours. */
  held: boolean;
}

export interface PlanInput {
  channels: readonly CircularChannel[];
  staff: boolean;
  urgent: boolean;
  emergency: boolean;
  sentAt: number;
  waitMinutes: number;
  quietFrom: string;
  quietTo: string;
}

/**
 * The steps of a circular. App goes at once. WhatsApp (and SMS when it is ticked alone) goes after the wait to guardians who have not read;
 * SMS ticked with WhatsApp is the fallback for guardians whose WhatsApp cannot be delivered, released together with WhatsApp. Email goes at once.
 * Urgent has no wait. Anything that is not Emergency waits for the end of quiet hours (the later of "sent plus wait" and the quiet end).
 */
export function planSteps(i: PlanInput): PlannedStep[] {
  const steps: PlannedStep[] = [{ key: 'app', dueAt: i.sentAt, held: false }];
  if (i.staff) return steps;
  const place = (key: StepKey, base: number): PlannedStep => {
    const end = i.emergency ? null : quietEndAfter(base, i.quietFrom, i.quietTo);
    return { key, dueAt: end ?? base, held: end !== null };
  };
  const waitBase = i.urgent || i.emergency ? i.sentAt : i.sentAt + i.waitMinutes * MIN_MS;
  const wa = i.channels.includes('whatsapp');
  const sms = i.channels.includes('sms');
  if (wa) steps.push(place('whatsapp', waitBase));
  if (sms) steps.push(place('sms', waitBase));
  if (i.channels.includes('email')) steps.push(place('email', i.sentAt));
  return steps;
}

export const STEP_LABELS: Record<StepKey, string> = {
  app: 'App',
  whatsapp: 'WhatsApp after the wait',
  sms: 'SMS where WhatsApp failed',
  email: 'Email',
  reminder: 'Reminder',
};
export const stepLabel = (key: StepKey, channels: readonly CircularChannel[], n = 0): string => {
  if (key === 'reminder') return `Reminder ${n}`;
  if (key === 'sms' && !channels.includes('whatsapp')) return 'SMS after the wait';
  return STEP_LABELS[key];
};

/* ---------- credits and estimate (R6, R7) ---------- */

/** The largest possible number of paid messages: every guardian on each ticked paid channel. */
export const estimateCredits = (guardians: number, channels: readonly CircularChannel[]): number =>
  guardians * ((channels.includes('whatsapp') ? 1 : 0) + (channels.includes('sms') ? 1 : 0));

export function creditWarning(estimate: number, balance: number): string | null {
  if (estimate <= 0 || estimate <= balance) return null;
  if (balance <= 0) return 'No message credits are left. Only the app notification is sent.';
  return `Your balance is ${balance}. WhatsApp and SMS may stop. The app notification is still sent.`;
}

export const isLowBalance = (balance: number, warnAt: number): boolean => balance < warnAt;

/** In the demo a mobile ending in 9 has neither WhatsApp nor SMS; one ending in 0 has no WhatsApp (R17). */
export const NO_CHANNEL_DIGIT = '9';
export const SMS_ONLY_DIGIT = '0';
export type ChannelOutcome = 'whatsapp' | 'sms' | 'none';
export function whatsappOutcome(mobile: string, smsTicked: boolean): ChannelOutcome {
  if (mobile.endsWith(NO_CHANNEL_DIGIT)) return 'none';
  if (mobile.endsWith(SMS_ONLY_DIGIT)) return smsTicked ? 'sms' : 'none';
  return 'whatsapp';
}
/** A reminder goes on WhatsApp, or by SMS where WhatsApp is not available. */
export function reminderOutcome(mobile: string): ChannelOutcome {
  return whatsappOutcome(mobile, true);
}
/** SMS ticked alone: delivered unless the number ends in 9. */
export const smsOutcome = (mobile: string): ChannelOutcome => (mobile.endsWith(NO_CHANNEL_DIGIT) ? 'none' : 'sms');

/* ---------- numbers and read figures (R19) ---------- */

export const circularNumber = (yearStart: string, seq: number): string => `CIR/${yearStart.slice(2, 4)}/${String(seq).padStart(4, '0')}`;

/** Whole percent, cut down; null when nobody is in the audience. */
export const readPercent = (read: number, total: number): number | null => (total <= 0 ? null : Math.floor((read * 100) / total));

export function deliverySummary(read: number, total: number, unit: 'families' | 'staff' = 'families'): string {
  const pct = readPercent(read, total);
  if (pct === null) return unit === 'staff' ? 'No staff in this audience' : 'Nobody is in this audience';
  return `${read} of ${total} read (${pct}%)`;
}

/** Mean of read percents (whole percent, cut down); null with nothing to measure. */
export function meanPercent(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.floor(values.reduce((s, v) => s + v, 0) / values.length);
}

/* ---------- reminders (R20) ---------- */

const HOUR_MS = 3_600_000;
export interface ReminderBlock {
  code: 'REMINDER_LIMIT' | 'REMINDER_TOO_SOON';
  message: string;
  nextAt?: number;
}

/** Why a reminder cannot go now, or null. `sent` is the number of reminders already sent, `lastAt` the time of the last. */
export function reminderBlock(i: { sent: number; max: number; lastAt: number | null; gapHours: number; now: number }): ReminderBlock | null {
  if (i.sent >= i.max) return { code: 'REMINDER_LIMIT', message: `Sent ${i.sent} of ${i.max} reminders.` };
  if (i.lastAt !== null) {
    const nextAt = i.lastAt + i.gapHours * HOUR_MS;
    if (i.now < nextAt) {
      const hours = Math.floor((i.now - i.lastAt) / HOUR_MS);
      const sameDay = istDayStart(nextAt) === istDayStart(i.now);
      const when = sameDay ? timeText(nextAt) : `${timeText(nextAt)} on ${dayMonthText(nextAt)}`;
      const ago = hours < 1 ? 'less than an hour ago' : `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
      return { code: 'REMINDER_TOO_SOON', message: `Reminder sent ${ago}. Next at ${when}.`, nextAt };
    }
  }
  return null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayMonthText(at: number): string {
  const iso = new Date(at + IST_MS).toISOString();
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''}`;
}

/* ---------- input checks (R3) ---------- */

export const MSG = {
  title: 'Write a title',
  body: 'Write a message',
  channels: 'Pick at least one channel',
  audience: 'Choose who this is for',
  empty: 'Nobody is in this audience.',
  kind: 'Choose a circular, a poll or a consent form',
  staffApp: 'Staff notices go in the app only.',
} as const;

/** Title and body of a circular, trimmed; a message of spaces only is empty. */
export function checkText(title: string, body: string): Record<string, string> {
  const out: Record<string, string> = {};
  const t = title.trim();
  const b = body.trim();
  if (!t) out.title = MSG.title;
  else if (t.length > TITLE_MAX) out.title = `Use at most ${TITLE_MAX} characters.`;
  if (!b) out.body = MSG.body;
  else if (b.length > BODY_MAX) out.body = `Use at most ${BODY_MAX} characters.`;
  return out;
}

export interface AttachmentFacts {
  name: string;
  size: number;
  type: string;
}
export interface AttachmentProblem {
  code: 'ATTACHMENT_LIMIT' | 'FILE_INVALID';
  message: string;
}

export const extensionOf = (name: string): string => (name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '');

export function checkAttachments(files: readonly AttachmentFacts[], maxFiles: number, maxMb: number): AttachmentProblem | null {
  if (files.length > maxFiles) return { code: 'ATTACHMENT_LIMIT', message: `Attach up to ${maxFiles} files.` };
  for (const f of files) {
    if (!(FILE_EXTENSIONS as readonly string[]).includes(extensionOf(f.name))) return { code: 'FILE_INVALID', message: 'Only PDF, JPG, PNG, DOCX or XLSX files are allowed.' };
    if (f.size > maxMb * MB) return { code: 'FILE_INVALID', message: `This file is too large. The limit is ${maxMb} MB.` };
  }
  return null;
}

/** A reason (withdraw, return): 5 to 300 characters. */
export function checkReason(reason: string): string | null {
  const r = reason.trim();
  if (!r) return 'Write a reason.';
  if (r.length < REASON_MIN) return `Write at least ${REASON_MIN} characters.`;
  if (r.length > REASON_MAX) return `Use at most ${REASON_MAX} characters.`;
  return null;
}

/* ---------- texts (section 7): the SMS never carries the title or a child's name ---------- */

export const LINK_HOST = 'campusly.example';
export const linkOf = (token: string): string => `${LINK_HOST}/c/${token}`;

export const TEXTS = {
  whatsapp: (school: string, title: string, link: string): string => `New circular from ${school}: ${title}. Open the app to read. ${link}`,
  sms: (school: string, link: string): string => `${school}: new circular. Read it here: ${link}`,
  email: (school: string, title: string, body: string, link: string): { subject: string; body: string } => ({ subject: `${school}: ${title}`, body: `${body}\n\nRead it online: ${link}` }),
  reminderWhatsapp: (title: string, link: string): string => `Reminder: please read the school circular '${title}'. ${link}`,
  reminderSms: (school: string, link: string): string => `${school}: reminder to read the school circular. Read it here: ${link}`,
  staff: (title: string): string => `Staff notice: ${title}.`,
  approver: (division: string): string => `Circular to ${division} parents is waiting for your approval.`,
  approverReminder: (division: string, hours: number): string => `Circular to ${division} parents has been waiting for ${hours} hours.`,
  approved: 'Your circular is sent to parents.',
  returned: (reason: string): string => `Your circular is returned: ${reason}.`,
  unreachable: (n: number): string => `${n} ${n === 1 ? 'family' : 'families'} could not be reached. Please check their mobile numbers.`,
  creditsOver: (n: number): string => `WhatsApp and SMS could not be sent to ${n} ${n === 1 ? 'parent' : 'parents'}.`,
};
export const ALL_REACHED = 'Every family can be reached.';

/** "7-B", "7-B and 7-C", "7-B, 7-C and 7-D". */
export function joinLabels(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

/** "Class 6, Class 7" reads "Classes 6 and 7". */
export function classesText(labels: readonly string[]): string {
  if (labels.length > 1 && labels.every((l) => /^Class \d+$/.test(l))) return `Classes ${joinLabels(labels.map((l) => l.slice(6)))}`;
  return joinLabels(labels);
}
