import type { ApproverRule, CommunicationRulesDto, SenderRoleKey } from '@/api/dto/communication';
import { CHAT_OVERSIGHT_MODES, DEFAULT_CHAT_RULES, type ChatOversightMode } from '@/domain/chat';

/** The numbers the rules page accepts: the same limits the server checks (brief 14a, section 3.1). */
export const RULE_LIMITS = {
  waitMinutes: { min: 5, max: 240 },
  maxReminders: { min: 1, max: 5 },
  reminderGapHours: { min: 1, max: 72 },
  maxAttachments: { min: 1, max: 5 },
  maxFileMb: { min: 1, max: 10 },
  studentFromClass: { min: 1, max: 12 },
} as const;

export type NumberKey = keyof typeof RULE_LIMITS;
export const NUMBER_KEYS = Object.keys(RULE_LIMITS) as NumberKey[];

/** Roles that may be ticked for the whole school; Emergency leaves the Coordinator out (brief 3.1). */
export const WHOLE_SCHOOL_ROLES: readonly SenderRoleKey[] = ['principal', 'vice_principal', 'administrative_officer', 'coordinator'];
export const EMERGENCY_ROLES: readonly SenderRoleKey[] = ['principal', 'vice_principal', 'administrative_officer'];
export const SENDER_ROLE_LABELS: Record<SenderRoleKey, string> = {
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  administrative_officer: 'Administrative Officer',
  coordinator: 'Coordinator',
};
export const APPROVER_LABELS: Record<ApproverRule, string> = { coordinator: 'Coordinator', principal: 'Principal', either: 'Either of them' };

/** Typed text for the boxes, so an empty box can be typed and checked on Save. */
export interface RulesDraft {
  quietFrom: string;
  quietTo: string;
  parentsCanChat: boolean;
  chatWith: CommunicationRulesDto['chatWith'];
  /** The school switch for the whole chat (Flow 14a-4). */
  chatOn: boolean;
  chatOversight: ChatOversightMode;
  /** The hours teachers usually reply, typed as HH:MM. Shown to parents only. */
  chatDeskFrom: string;
  chatDeskTo: string;
  wholeSchoolRoles: SenderRoleKey[];
  emergencyRoles: SenderRoleKey[];
  teacherApproval: boolean;
  approver: ApproverRule;
  waitMinutes: string;
  maxReminders: string;
  reminderGapHours: string;
  maxAttachments: string;
  maxFileMb: string;
  studentFromClass: string;
}

/** Keeps a ticked list in the order of `all` so that two drafts of the same ticks compare equal. */
const inOrder = (all: readonly SenderRoleKey[], ticked: readonly SenderRoleKey[]): SenderRoleKey[] => all.filter((r) => ticked.includes(r));

export const toDraft = (r: CommunicationRulesDto): RulesDraft => ({
  quietFrom: r.quietFrom,
  quietTo: r.quietTo,
  parentsCanChat: r.parentsCanChat,
  chatWith: r.chatWith,
  chatOn: r.chatOn ?? DEFAULT_CHAT_RULES.chatOn,
  chatOversight: r.chatOversight ?? DEFAULT_CHAT_RULES.chatOversight,
  chatDeskFrom: r.chatDeskFrom ?? DEFAULT_CHAT_RULES.chatDeskFrom,
  chatDeskTo: r.chatDeskTo ?? DEFAULT_CHAT_RULES.chatDeskTo,
  wholeSchoolRoles: inOrder(WHOLE_SCHOOL_ROLES, r.wholeSchoolRoles),
  emergencyRoles: inOrder(EMERGENCY_ROLES, r.emergencyRoles),
  teacherApproval: r.teacherApproval,
  approver: r.approver,
  waitMinutes: String(r.waitMinutes),
  maxReminders: String(r.maxReminders),
  reminderGapHours: String(r.reminderGapHours),
  maxAttachments: String(r.maxAttachments),
  maxFileMb: String(r.maxFileMb),
  studentFromClass: String(r.studentFromClass),
});

/** The rules the typed text means. Call it only after `rulesProblems` found nothing. */
export const rulesOf = (d: RulesDraft): CommunicationRulesDto => ({
  quietFrom: d.quietFrom.trim(),
  quietTo: d.quietTo.trim(),
  parentsCanChat: d.parentsCanChat,
  chatWith: d.chatWith,
  chatOn: d.chatOn,
  chatOversight: d.chatOversight,
  chatDeskFrom: d.chatDeskFrom.trim(),
  chatDeskTo: d.chatDeskTo.trim(),
  wholeSchoolRoles: [...d.wholeSchoolRoles],
  emergencyRoles: [...d.emergencyRoles],
  teacherApproval: d.teacherApproval,
  approver: d.approver,
  waitMinutes: Number(d.waitMinutes.trim()),
  maxReminders: Number(d.maxReminders.trim()),
  reminderGapHours: Number(d.reminderGapHours.trim()),
  maxAttachments: Number(d.maxAttachments.trim()),
  maxFileMb: Number(d.maxFileMb.trim()),
  studentFromClass: Number(d.studentFromClass.trim()),
});

export const timeOk = (v: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim());
const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);

export const NUMBER_LABELS: Record<NumberKey, string> = {
  waitMinutes: 'Wait before WhatsApp (minutes)',
  maxReminders: 'Most reminders per circular',
  reminderGapHours: 'Hours between reminders',
  maxAttachments: 'Files per circular',
  maxFileMb: 'Largest file (MB)',
  studentFromClass: 'Students see notices from class',
};

/** Field messages keyed by the DTO field name, so a server message for the same name lands on the same box. */
export function rulesProblems(d: RulesDraft): Record<string, string> {
  const out: Record<string, string> = {};
  if (!timeOk(d.quietFrom)) out.quietFrom = 'Enter the time as HH:MM, for example 21:00.';
  if (!timeOk(d.quietTo)) out.quietTo = 'Enter the time as HH:MM, for example 07:00.';
  if (!out.quietFrom && !out.quietTo && d.quietFrom.trim() === d.quietTo.trim()) out.quietTo = 'Quiet hours need two different times.';
  if (!CHAT_OVERSIGHT_MODES.includes(d.chatOversight)) out.chatOversight = 'Choose who can open a chat.';
  if (!timeOk(d.chatDeskFrom)) out.chatDeskFrom = 'Enter a time like 08:00.';
  if (!timeOk(d.chatDeskTo)) out.chatDeskTo = 'Enter a time like 16:00.';
  if (!out.chatDeskFrom && !out.chatDeskTo) {
    if (d.chatDeskFrom.trim() === d.chatDeskTo.trim()) out.chatDeskTo = 'Reply hours need two different times.';
    else if (d.chatDeskTo.trim() < d.chatDeskFrom.trim()) out.chatDeskTo = 'The reply hours end on the same day: choose a time after the start.';
  }
  for (const k of NUMBER_KEYS) {
    const { min, max } = RULE_LIMITS[k];
    const n = whole(d[k]);
    if (!Number.isInteger(n) || n < min || n > max) out[k] = `Enter a whole number from ${min} to ${max}.`;
  }
  return out;
}

/** The chat rules in plain words, from what is typed (a live preview beside the boxes; the saved summary is the server's "In short"). */
export function chatPreview(d: RulesDraft): string[] {
  if (!d.chatOn) return ['Chat is switched off. Nobody can send a message. Existing chats can still be read.'];
  const start = !d.parentsCanChat
    ? 'Only teachers can start a chat. Parents can reply.'
    : d.chatWith === 'class_teacher'
      ? 'Parents can start a chat with the class teacher.'
      : 'Parents can start a chat with the class teacher and the subject teachers.';
  const oversight = d.chatOversight === 'any_thread' ? 'Leaders can open any chat and every opening is recorded.' : 'Leaders can open a chat only after a message in it is reported.';
  const hours = timeOk(d.chatDeskFrom) && timeOk(d.chatDeskTo) ? `Teachers usually reply between ${d.chatDeskFrom.trim()} and ${d.chatDeskTo.trim()}.` : 'Enter the hours teachers usually reply.';
  const quiet = timeOk(d.quietFrom) && timeOk(d.quietTo) ? ` A message sent between ${d.quietFrom.trim()} and ${d.quietTo.trim()} is delivered at ${d.quietTo.trim()}.` : '';
  return [`${start} ${oversight}`, `${hours}${quiet}`];
}
