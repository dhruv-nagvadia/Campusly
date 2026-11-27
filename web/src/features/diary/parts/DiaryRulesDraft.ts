import type { DiaryRulesDto, NoteCategory, NoteWriterRule } from '@/api/dto/diary';
import { APPROVAL_CATEGORY_CHOICES, checkDiaryRules, FILE_TYPE_CHOICES } from '@/domain/diary';

/** The boxes of the Diary rules the page edits, as typed text so an empty box can be typed and checked on Save. The notes settings (14b-II) and the behaviour log switch (14b-III) are edited here too. */
export interface DiaryRulesDraft {
  /** 'off' or a class number 1 to 12. */
  onlineFromClass: string;
  homeworkFromClass: string;
  /** Empty means no limit. */
  dailyLimit: string;
  noHomeworkDays: string;
  maxAttachments: string;
  maxFileMb: string;
  maxVoiceSec: string;
  allowedTypes: string[];
  noteWriters: NoteWriterRule;
  approvalCategories: NoteCategory[];
  notSeenDays: string;
  maxStudentsPerNote: string;
  behaviourLogOn: boolean;
}

export const NUMBER_KEYS = ['homeworkFromClass', 'dailyLimit', 'noHomeworkDays', 'maxAttachments', 'maxFileMb', 'maxVoiceSec', 'notSeenDays', 'maxStudentsPerNote'] as const;
export type NumberKey = (typeof NUMBER_KEYS)[number];

export const NUMBER_LABELS: Record<NumberKey, string> = {
  homeworkFromClass: 'Homework expected from class',
  dailyLimit: 'Most homework items a day for a division',
  noHomeworkDays: 'Days without homework before a division is listed',
  maxAttachments: 'Files per homework',
  maxFileMb: 'Largest file (MB)',
  maxVoiceSec: 'Longest voice note (seconds)',
  notSeenDays: 'School days before a note is "not seen"',
  maxStudentsPerNote: 'Students in one note',
};

export const NUMBER_HELPERS: Record<NumberKey, string> = {
  homeworkFromClass: 'Classes below this are not listed when a division has no homework. 1 to 12.',
  dailyLimit: 'The teacher gets a warning above this number and can still post. 1 to 20, or leave it empty for no limit.',
  noHomeworkDays: 'Working days. 1 to 10.',
  maxAttachments: '1 to 10.',
  maxFileMb: 'Each file, in megabytes. 1 to 25.',
  maxVoiceSec: '15 to 300.',
  notSeenDays: 'A sent note nobody has acknowledged after this many school days goes on the class teacher list. 1 to 10.',
  maxStudentsPerNote: 'How many children one note can be written for at a time. 1 to 30.',
};

/** Types in the order the page lists them, so two drafts of the same ticks compare equal. */
const inOrder = (types: readonly string[]): string[] => FILE_TYPE_CHOICES.filter((t) => types.includes(t));
const categoriesInOrder = (cats: readonly NoteCategory[]): NoteCategory[] => APPROVAL_CATEGORY_CHOICES.filter((c) => cats.includes(c));

export const toDraft = (r: DiaryRulesDto): DiaryRulesDraft => ({
  onlineFromClass: r.onlineFromClass === null ? 'off' : String(r.onlineFromClass),
  homeworkFromClass: String(r.homeworkFromClass),
  dailyLimit: r.dailyLimit === null ? '' : String(r.dailyLimit),
  noHomeworkDays: String(r.noHomeworkDays),
  maxAttachments: String(r.maxAttachments),
  maxFileMb: String(r.maxFileMb),
  maxVoiceSec: String(r.maxVoiceSec),
  allowedTypes: inOrder(r.allowedTypes),
  noteWriters: r.noteWriters,
  approvalCategories: categoriesInOrder(r.approvalCategories),
  notSeenDays: String(r.notSeenDays),
  maxStudentsPerNote: String(r.maxStudentsPerNote),
  behaviourLogOn: r.behaviourLogOn,
});

const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);

/** The rules the typed text means. */
export const rulesOf = (base: DiaryRulesDto, d: DiaryRulesDraft): DiaryRulesDto => ({
  ...base,
  onlineFromClass: d.onlineFromClass === 'off' ? null : whole(d.onlineFromClass),
  homeworkFromClass: whole(d.homeworkFromClass),
  dailyLimit: d.dailyLimit.trim() === '' ? null : whole(d.dailyLimit),
  noHomeworkDays: whole(d.noHomeworkDays),
  maxAttachments: whole(d.maxAttachments),
  maxFileMb: whole(d.maxFileMb),
  maxVoiceSec: whole(d.maxVoiceSec),
  allowedTypes: [...d.allowedTypes],
  noteWriters: d.noteWriters,
  approvalCategories: [...d.approvalCategories],
  notSeenDays: whole(d.notSeenDays),
  maxStudentsPerNote: whole(d.maxStudentsPerNote),
  behaviourLogOn: d.behaviourLogOn,
});

/** Field messages keyed by the DTO field name, from the same check the server runs. */
export const rulesProblems = (base: DiaryRulesDto, d: DiaryRulesDraft): Record<string, string> => checkDiaryRules(rulesOf(base, d));
