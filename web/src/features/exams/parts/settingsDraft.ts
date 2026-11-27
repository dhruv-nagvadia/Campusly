import type { ExamCellMemberDto, ExamGroupDto, ExamGroupsInputDto, ExamSettingsDto, ExamSettingsInputDto, ExamSettingsLimitsDto } from '@/api/dto/exams';
import { HALL_TICKET_INSTRUCTIONS_DEFAULT, type ExamCellScopeKind, type ExamSettingsValues, type MixMode, type NoticeMode, type RoundTo, type SeatMode } from '@/domain/exams';
import { CLASS_KEYS, CLASS_LABELS, type Board, type ClassKey } from '@/domain/school';
import { wholeOf } from '../examsUi';

/* ---------- settings and members (saved together) ---------- */

export interface MemberDraft {
  staffId: string;
  name: string;
  designation: string;
  scopeKind: ExamCellScopeKind;
  groupIds: string[];
}

/** Typed text for the number boxes; the other values keep their type. */
export interface SettingsDraft {
  noticeDays: string;
  noticeMode: NoticeMode;
  reminderTime: string;
  reportingMinutes: string;
  seatMode: SeatMode;
  mixMode: MixMode;
  invigilators: string;
  nonTeachingInvigilate: boolean;
  hallTicketPhoto: boolean;
  hallTicketSignature: boolean;
  hallTicketInstructions: string;
  studentFromClass: ClassKey;
  roundTo: RoundTo;
  noClassesDuringExams: boolean;
  members: MemberDraft[];
}

const memberOf = (m: ExamCellMemberDto): MemberDraft => ({ staffId: m.staffId, name: m.name, designation: m.designation, scopeKind: m.scope.kind, groupIds: [...m.scope.groupIds].sort() });

export const draftOfSettings = (d: ExamSettingsDto): SettingsDraft => ({
  noticeDays: String(d.settings.noticeDays),
  noticeMode: d.settings.noticeMode,
  reminderTime: d.settings.reminderTime,
  reportingMinutes: String(d.settings.reportingMinutes),
  seatMode: d.settings.seatMode,
  mixMode: d.settings.mixMode,
  invigilators: String(d.settings.invigilators),
  nonTeachingInvigilate: d.settings.nonTeachingInvigilate,
  hallTicketPhoto: d.settings.hallTicketPhoto,
  hallTicketSignature: d.settings.hallTicketSignature,
  hallTicketInstructions: d.settings.hallTicketInstructions,
  studentFromClass: d.settings.studentFromClass,
  roundTo: d.settings.roundTo,
  noClassesDuringExams: d.settings.noClassesDuringExams,
  members: d.members.map(memberOf),
});

export const USUAL_INSTRUCTIONS = HALL_TICKET_INSTRUCTIONS_DEFAULT;

const timeOk = (v: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim());

/** Field messages that stop a save. Keys are the field names the server uses without the `settings.` prefix, and `members.N.staffId|scope`. */
export function settingsProblems(d: SettingsDraft, l: ExamSettingsLimitsDto): Record<string, string> {
  const out: Record<string, string> = {};
  const range = (key: string, text: string, lo: number, hi: number) => {
    const n = wholeOf(text);
    if (!Number.isInteger(n) || n < lo || n > hi) out[key] = `Enter a whole number from ${lo} to ${hi}.`;
  };
  range('noticeDays', d.noticeDays, l.noticeDaysMin, l.noticeDaysMax);
  range('reportingMinutes', d.reportingMinutes, l.reportingMinutesMin, l.reportingMinutesMax);
  range('invigilators', d.invigilators, l.invigilatorsMin, l.invigilatorsMax);
  if (!timeOk(d.reminderTime)) out.reminderTime = 'Enter the time as HH:MM, for example 18:00.';
  else if (d.reminderTime < l.reminderTimeMin || d.reminderTime > l.reminderTimeMax) out.reminderTime = `Choose a time between ${l.reminderTimeMin} and ${l.reminderTimeMax}.`;
  if (d.hallTicketInstructions.length > l.instructionsMax) out.hallTicketInstructions = `Use ${l.instructionsMax} characters or fewer.`;
  if (d.members.length > l.membersMax) out.members = `Name at most ${l.membersMax} people.`;
  d.members.forEach((m, i) => {
    if (m.scopeKind === 'groups' && m.groupIds.length === 0) out[`members.${i}.scope`] = 'Choose at least one exam group.';
  });
  return out;
}

export const settingsInput = (d: SettingsDraft): ExamSettingsInputDto => {
  const settings: ExamSettingsValues = {
    noticeDays: Number(d.noticeDays.trim()),
    noticeMode: d.noticeMode,
    reminderTime: d.reminderTime.trim(),
    reportingMinutes: Number(d.reportingMinutes.trim()),
    seatMode: d.seatMode,
    mixMode: d.mixMode,
    invigilators: Number(d.invigilators.trim()),
    nonTeachingInvigilate: d.nonTeachingInvigilate,
    hallTicketPhoto: d.hallTicketPhoto,
    hallTicketSignature: d.hallTicketSignature,
    hallTicketInstructions: d.hallTicketInstructions,
    studentFromClass: d.studentFromClass,
    roundTo: d.roundTo,
    noClassesDuringExams: d.noClassesDuringExams,
  };
  return { settings, members: d.members.map((m) => ({ staffId: m.staffId, scope: { kind: m.scopeKind, groupIds: m.scopeKind === 'groups' ? [...m.groupIds] : [] } })) };
};

/** Maps a server field (`settings.reminderTime`, `members.2.staffId`) onto the keys of `settingsProblems`; null when the page has no box for it. */
export const settingsFieldKey = (name: string): string | null => {
  if (name.startsWith('settings.')) return name.slice('settings.'.length);
  if (/^members(\.\d+\.\w+)?$/.test(name)) return name;
  return null;
};

/* ---------- exam groups (saved on their own) ---------- */

export interface GroupDraft {
  /** Absent for a new group. */
  id?: string;
  name: string;
  board: Board;
  from: ClassKey;
  to: ClassKey;
  noFormalExams: boolean;
  /** Read only, from the server (a new group has none). */
  exams: number;
  locked: boolean;
  schemeName: string | null;
  readinessText: string;
  classText: string;
}

export const classLabel = (k: ClassKey): string => CLASS_LABELS[k];

/** The class keys of the school for one board, in class order. */
export const keysOfBoard = (classes: { key: ClassKey; board: Board }[], board: Board): ClassKey[] => {
  const have = new Set(classes.filter((c) => c.board === board).map((c) => c.key));
  return CLASS_KEYS.filter((k) => have.has(k));
};

export const groupKeys = (g: Pick<GroupDraft, 'from' | 'to' | 'board'>, boardKeys: ClassKey[]): ClassKey[] => {
  const lo = CLASS_KEYS.indexOf(g.from);
  const hi = CLASS_KEYS.indexOf(g.to);
  return boardKeys.filter((k) => CLASS_KEYS.indexOf(k) >= lo && CLASS_KEYS.indexOf(k) <= hi);
};

export const draftOfGroup = (g: ExamGroupDto): GroupDraft => {
  const keys = [...g.classKeys].sort((a, b) => CLASS_KEYS.indexOf(a) - CLASS_KEYS.indexOf(b));
  return {
    id: g.id,
    name: g.name,
    board: g.board,
    from: (keys[0] ?? '1') as ClassKey,
    to: (keys[keys.length - 1] ?? '1') as ClassKey,
    noFormalExams: g.noFormalExams,
    exams: g.exams,
    locked: g.locked,
    schemeName: g.schemeName,
    readinessText: g.noFormalExams ? 'No formal exams' : g.readiness.ready ? 'Ready for marks entry' : (g.readiness.text ?? 'Not ready'),
    classText: g.classText,
  };
};

/** Field messages that stop a groups save. Keys: `groups.N.name`, `groups.N.classKeys`, `groups`. */
export function groupsProblems(groups: GroupDraft[], classes: { key: ClassKey; board: Board }[], nameMax: number, groupsMax: number): Record<string, string> {
  const out: Record<string, string> = {};
  if (groups.length > groupsMax) out.groups = `Use at most ${groupsMax} groups.`;
  const names = new Set<string>();
  groups.forEach((g, i) => {
    const n = g.name.trim();
    if (n.length === 0) out[`groups.${i}.name`] = 'Enter the group name.';
    else if (n.length > nameMax) out[`groups.${i}.name`] = `Use ${nameMax} characters or fewer.`;
    else if (names.has(n.toLowerCase())) out[`groups.${i}.name`] = 'Use each group name once.';
    names.add(n.toLowerCase());
    if (CLASS_KEYS.indexOf(g.from) > CLASS_KEYS.indexOf(g.to)) out[`groups.${i}.classKeys`] = 'Choose classes that follow each other.';
    else if (groupKeys(g, keysOfBoard(classes, g.board)).length === 0) out[`groups.${i}.classKeys`] = 'Choose at least one class the school has.';
  });
  const boards = [...new Set(classes.map((c) => c.board))];
  for (const board of boards) {
    const boardKeys = keysOfBoard(classes, board);
    for (const k of boardKeys) {
      const n = groups.filter((g) => g.board === board && groupKeys(g, boardKeys).includes(k)).length;
      if (n === 0) out[`unplaced.${board}.${k}`] = `${classLabel(k)} is in no group.`;
      if (n > 1) out[`twice.${board}.${k}`] = `${classLabel(k)} is in two groups.`;
    }
  }
  return out;
}

export const groupsInput = (groups: GroupDraft[], classes: { key: ClassKey; board: Board }[]): ExamGroupsInputDto => ({
  groups: groups.map((g) => ({ ...(g.id ? { id: g.id } : {}), name: g.name.trim(), board: g.board, classKeys: groupKeys(g, keysOfBoard(classes, g.board)), noFormalExams: g.noFormalExams })),
});
