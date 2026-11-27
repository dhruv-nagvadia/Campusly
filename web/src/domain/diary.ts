import type { DiaryRulesDto, DueState, HomeworkAttachmentDto, HomeworkType, NoteCategory, SubmissionFileDto } from '@/api/dto/diary';
import { checkReason, joinLabels, meanPercent, readPercent, REASON_MAX, REASON_MIN } from './communication';
import { CLASS_KEYS, type ClassKey } from './school';

/**
 * Flow 14b-I rules of homework, classwork, submissions and the Diary rules row: pure functions shared by the screens and the mock server.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14b-diary.md (sections 3, 4 HW1 to HW17). Dates are yyyy-mm-dd.
 */

/* ---------- limits and defaults ---------- */

export const TITLE_MAX = 120;
export const INSTRUCTIONS_MAX = 2000;
export const REMARK_MAX = 200;
export { REASON_MIN, REASON_MAX };
/** Classwork may be added for today or up to this many school days back (Q22). */
export const CLASSWORK_DAYS_BACK = 2;
/** What a parent uploads (fixed by the SRS): up to 5 photos or 1 PDF, 10 MB each. */
export const SUBMIT_PHOTOS = 5;
export const SUBMIT_PDFS = 1;
export const SUBMIT_MB = 10;
export const MB = 1024 * 1024;
/** Homework lists and the parent Diary send this many items a page. */
export const PAGE_SIZE = 20;
export const PARENT_PAGE_SIZE = 30;
/** The overview looks at this many school days. */
export const OVERVIEW_DAYS = 5;

export const DEFAULT_DIARY_RULES: DiaryRulesDto = {
  noteWriters: 'all_subject_teachers',
  approvalCategories: ['behaviour'],
  notSeenDays: 2,
  onlineFromClass: 6,
  homeworkFromClass: 1,
  dailyLimit: null,
  noHomeworkDays: 3,
  maxStudentsPerNote: 10,
  maxAttachments: 5,
  maxFileMb: 10,
  maxVoiceSec: 120,
  allowedTypes: ['JPG', 'PNG', 'PDF'],
  behaviourLogOn: true,
};

export const FILE_TYPE_CHOICES = ['JPG', 'PNG', 'PDF'] as const;
export const APPROVAL_CATEGORY_CHOICES: readonly NoteCategory[] = ['academic', 'behaviour', 'health'];

const inRange = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;
const wholeNumber = (lo: number, hi: number): string => `Enter a whole number from ${lo} to ${hi}.`;

/** Field messages of the rules form, keyed by `DiaryRulesDto` field; empty when valid. */
export function checkDiaryRules(r: Partial<Record<keyof DiaryRulesDto, unknown>>): Record<string, string> {
  const out: Record<string, string> = {};
  if (r.noteWriters !== 'all_subject_teachers' && r.noteWriters !== 'class_teachers_only') out.noteWriters = 'Choose who may write notes.';
  if (!Array.isArray(r.approvalCategories) || !r.approvalCategories.every((c) => (APPROVAL_CATEGORY_CHOICES as readonly unknown[]).includes(c))) out.approvalCategories = 'Choose from Academic, Behaviour and Health.';
  if (!inRange(r.notSeenDays, 1, 10)) out.notSeenDays = wholeNumber(1, 10);
  if (r.onlineFromClass !== null && !inRange(r.onlineFromClass, 1, 12)) out.onlineFromClass = 'Choose a class from 1 to 12, or Off.';
  if (!inRange(r.homeworkFromClass, 1, 12)) out.homeworkFromClass = wholeNumber(1, 12);
  if (r.dailyLimit !== null && !inRange(r.dailyLimit, 1, 20)) out.dailyLimit = 'Enter a whole number from 1 to 20, or leave it empty for no limit.';
  if (!inRange(r.noHomeworkDays, 1, 10)) out.noHomeworkDays = wholeNumber(1, 10);
  if (!inRange(r.maxStudentsPerNote, 1, 30)) out.maxStudentsPerNote = wholeNumber(1, 30);
  if (!inRange(r.maxAttachments, 1, 10)) out.maxAttachments = wholeNumber(1, 10);
  if (!inRange(r.maxFileMb, 1, 25)) out.maxFileMb = wholeNumber(1, 25);
  if (!inRange(r.maxVoiceSec, 15, 300)) out.maxVoiceSec = wholeNumber(15, 300);
  if (!Array.isArray(r.allowedTypes) || r.allowedTypes.length === 0 || !r.allowedTypes.every((t) => (FILE_TYPE_CHOICES as readonly unknown[]).includes(t))) out.allowedTypes = 'Allow at least one of JPG, PNG and PDF.';
  if (typeof r.behaviourLogOn !== 'boolean') out.behaviourLogOn = 'Choose On or Off.';
  return out;
}

const CATEGORY_TEXT: Record<NoteCategory, string> = { appreciation: 'Appreciation', academic: 'Academic', behaviour: 'Behaviour', health: 'Health', general: 'General' };

/** Plain-language lines that follow from the saved values (the "In short" block). */
export function diaryRulesPreview(r: DiaryRulesDto): string[] {
  const cats = r.approvalCategories.map((c) => CATEGORY_TEXT[c]);
  return [
    r.onlineFromClass === null ? 'Students do not submit homework online. Every homework is done in the notebook.' : `Students of Class ${r.onlineFromClass} and above can submit homework online when the teacher ticks it.`,
    `Homework is expected from Class ${r.homeworkFromClass}. A division with none in ${r.noHomeworkDays} working days is listed for the Coordinator.`,
    r.dailyLimit === null ? 'There is no limit on homework items a day for a division.' : `A division with ${r.dailyLimit} homework items a day gets a warning; the teacher can still post.`,
    `A teacher attaches up to ${r.maxAttachments} files (${joinLabels(r.allowedTypes)}) of ${r.maxFileMb} MB each, and a voice note up to ${r.maxVoiceSec} seconds.`,
    r.noteWriters === 'all_subject_teachers' ? 'Every subject teacher can write a note to the parents of a child in a division they teach.' : 'Only the class teacher and the co-class teacher can write notes to parents.',
    cats.length === 0 ? 'Notes to parents go out at once.' : `${joinLabels(cats)} notes are checked before the parent sees them.`,
    `A note nobody has seen after ${r.notSeenDays} school days goes on the class teacher's list.`,
    r.behaviourLogOn ? 'The behaviour log is on: Sent Appreciation and Behaviour notes give points that only staff see.' : 'The behaviour log is off: no points are shown to anyone, and no note is deleted.',
  ];
}

/* ---------- classes ---------- */

/** The class number 1 to 12 of a class key; 0 below Class 1 (nursery, junior and senior KG). */
export const classNumberOf = (key: ClassKey): number => {
  const n = Number(key);
  return Number.isInteger(n) && (CLASS_KEYS as readonly string[]).includes(key) ? n : 0;
};

/** The tick "Students submit online" is offered (HW6): homework, and the class at or above the rule. */
export const onlineOffered = (classNumber: number, type: HomeworkType, rules: Pick<DiaryRulesDto, 'onlineFromClass'>): boolean => type === 'homework' && rules.onlineFromClass !== null && classNumber >= rules.onlineFromClass;

/** Classes that must get homework for the "No homework in N days" check (Q18): from the rule, never below Class 1. */
export const homeworkExpected = (classNumber: number, rules: Pick<DiaryRulesDto, 'homeworkFromClass'>): boolean => classNumber >= Math.max(1, rules.homeworkFromClass);

/* ---------- text and dates ---------- */

export const MSG = {
  title: 'Give the homework a title',
  titleClasswork: 'Give the classwork a title',
  targets: 'Choose a division and subject',
  dueDate: 'Choose a due date',
  duePast: 'Due date is in the past',
  dueYear: 'Due date must be inside the academic year',
  taughtOn: 'Choose the day it was taught',
  noStudents: 'Nobody is in this division and subject yet.',
  noFiles: 'Add a photo or a PDF',
  remarkRedo: 'Write what to do again',
} as const;

/** Title and instructions, trimmed; a title of spaces only is empty. */
export function checkHomeworkText(type: HomeworkType, title: string, instructions: string): Record<string, string> {
  const out: Record<string, string> = {};
  const t = title.trim();
  if (!t) out.title = type === 'classwork' ? MSG.titleClasswork : MSG.title;
  else if (t.length > TITLE_MAX) out.title = `Use at most ${TITLE_MAX} characters.`;
  if (instructions.trim().length > INSTRUCTIONS_MAX) out.instructions = `Use at most ${INSTRUCTIONS_MAX} characters.`;
  return out;
}

export interface DueProblem {
  code: 'DUE_PAST' | 'VALIDATION_ERROR';
  message: string;
}

/** A due date is today or later and inside the academic year (HW5). A Sunday or a holiday is accepted with a notice, not here. */
export function checkDueDate(due: string | undefined, today: string, yearStart: string, yearEnd: string): DueProblem | null {
  if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { code: 'VALIDATION_ERROR', message: MSG.dueDate };
  if (due < today) return { code: 'DUE_PAST', message: MSG.duePast };
  if (due < yearStart || due > yearEnd) return { code: 'VALIDATION_ERROR', message: MSG.dueYear };
  return null;
}

/** Classwork day: one of the allowed school days (today and up to 2 school days back, newest last). */
export const checkTaughtOn = (taughtOn: string | undefined, allowed: readonly string[]): string | null => (!taughtOn || !allowed.includes(taughtOn) ? MSG.taughtOn : null);

/** "5-A already has 3 homework items today." when the division reached the limit (warn, never block: HW8). */
export const dailyLimitWarning = (postedToday: number, limit: number | null, label: string): string | null =>
  limit !== null && postedToday >= limit ? `${label} already has ${postedToday} homework ${postedToday === 1 ? 'item' : 'items'} today.` : null;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "14 Oct" */
export const dayMonth = (date: string): string => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1] ?? ''}`;

/** "14 Oct is a holiday: Diwali" or "14 Oct is a Sunday". */
export const noSchoolNotice = (date: string, reason: string): string => (/^(Sunday|Weekly off|Sat)/i.test(reason) ? `${dayMonth(date)} is ${/^sunday/i.test(reason) ? 'a Sunday' : `a day off (${reason})`}` : `${dayMonth(date)} is a holiday: ${reason}`);

export const dueStateOf = (due: string | null, today: string): DueState => (!due ? 'none' : due > today ? 'upcoming' : due === today ? 'today' : 'past');

/* ---------- attachments ---------- */

export interface FileProblem {
  code: 'ATTACHMENT_LIMIT' | 'FILE_INVALID';
  message: string;
}

const extensionOf = (name: string): string => (name.includes('.') ? (name.split('.').pop() ?? '').toUpperCase() : '');
const EXTENSION_ALIASES: Record<string, string> = { JPEG: 'JPG' };

/** Attachments of a homework: count, type and size by the rules (HW7). Links need http:// or https://; a voice note has a length. */
export function checkHomeworkAttachments(files: readonly HomeworkAttachmentDto[], rules: Pick<DiaryRulesDto, 'maxAttachments' | 'maxFileMb' | 'maxVoiceSec' | 'allowedTypes'>): FileProblem | null {
  if (files.length > rules.maxAttachments) return { code: 'ATTACHMENT_LIMIT', message: `Attach up to ${rules.maxAttachments} files.` };
  if (files.filter((f) => f.kind === 'voice').length > 1) return { code: 'ATTACHMENT_LIMIT', message: 'Attach one voice note.' };
  for (const f of files) {
    if (f.kind === 'link') {
      if (!/^https?:\/\/\S+$/i.test(f.url ?? '')) return { code: 'FILE_INVALID', message: 'A link must start with http:// or https://' };
      continue;
    }
    if (f.kind === 'voice') {
      if (!f.durationSec || f.durationSec < 1 || f.durationSec > rules.maxVoiceSec) return { code: 'FILE_INVALID', message: `A voice note can be up to ${rules.maxVoiceSec} seconds.` };
      continue;
    }
    const ext = EXTENSION_ALIASES[extensionOf(f.name)] ?? extensionOf(f.name);
    const kindOk = f.kind === 'pdf' ? ext === 'PDF' : ext === 'JPG' || ext === 'PNG';
    const allowed = `Photos and PDFs up to ${rules.maxFileMb} MB are allowed`;
    if (!kindOk || !rules.allowedTypes.includes(ext) || !(f.size > 0) || f.size > rules.maxFileMb * MB) return { code: 'FILE_INVALID', message: allowed };
  }
  return null;
}

/** What a parent uploads: up to 5 photos or 1 PDF (not both), 10 MB each, never empty (HW12). */
export function checkSubmissionFiles(files: readonly SubmissionFileDto[]): FileProblem | { code: 'VALIDATION_ERROR'; message: string } | null {
  if (files.length === 0) return { code: 'VALIDATION_ERROR', message: MSG.noFiles };
  const photos = files.filter((f) => f.kind === 'photo').length;
  const pdfs = files.filter((f) => f.kind === 'pdf').length;
  if (photos > SUBMIT_PHOTOS) return { code: 'ATTACHMENT_LIMIT', message: `Upload up to ${SUBMIT_PHOTOS} photos.` };
  if (pdfs > SUBMIT_PDFS) return { code: 'ATTACHMENT_LIMIT', message: 'Upload one PDF.' };
  if (photos > 0 && pdfs > 0) return { code: 'FILE_INVALID', message: 'Upload photos or one PDF, not both.' };
  for (const f of files) {
    const ext = extensionOf(f.name);
    const ok = f.kind === 'pdf' ? ext === 'PDF' : ext === 'JPG' || ext === 'JPEG' || ext === 'PNG';
    if (!ok) return { code: 'FILE_INVALID', message: 'Photos (JPG, PNG) and PDFs up to 10 MB are allowed' };
    if (!(f.size > 0) || f.size > SUBMIT_MB * MB) return { code: 'FILE_INVALID', message: `Photos and PDFs up to ${SUBMIT_MB} MB are allowed` };
  }
  return null;
}

/* ---------- remarks and reasons ---------- */

export { checkReason };

/** A review remark: up to 200 characters; a redo needs one (HW13). */
export function checkRemark(remark: string, required: boolean): string | null {
  const r = remark.trim();
  if (required && !r) return MSG.remarkRedo;
  if (r.length > REMARK_MAX) return `Use at most ${REMARK_MAX} characters.`;
  return null;
}

/* ---------- seen, submitted, to review ---------- */

/** Seen by parents (HW11): whole percent, cut down, so 100 only when every child has seen it. Null when nobody could see it. */
export const seenPercent = (seen: number, total: number): number | null => readPercent(seen, total);
export { meanPercent };

export interface SubmissionCounts {
  submitted: number;
  toReview: number;
  reviewed: number;
  redo: number;
  late: number;
}

export function countSubmissions(rows: readonly { status: 'submitted' | 'reviewed' | 'redo'; late: boolean }[]): SubmissionCounts {
  return {
    submitted: rows.length,
    toReview: rows.filter((r) => r.status === 'submitted').length,
    reviewed: rows.filter((r) => r.status === 'reviewed').length,
    redo: rows.filter((r) => r.status === 'redo').length,
    late: rows.filter((r) => r.late).length,
  };
}

/** "24/38 submitted" for online homework, "In notebook" for homework done in the notebook, "" for classwork. */
export const submissionText = (type: HomeworkType, online: boolean, submitted: number, students: number): string => (type === 'classwork' ? '' : online ? `${submitted}/${students} submitted` : 'In notebook');

/** "Missed in class" (HW14): Absent or on Leave. Late and Half day never show it. */
export const missedInClass = (status: string | undefined): boolean => status === 'A' || status === 'LV';

/* ---------- who may post: the pairs of a teacher (HW1), shared with 14c ---------- */

export interface Pair {
  divisionId: string;
  subjectId: string;
  /** Held only because the person covers a period of it on the date (BR-30-09). */
  cover: boolean;
}

export interface AllocationFact {
  divisionId: string;
  subjectId: string;
  staffId: string;
  from: string;
  to?: string | undefined;
}

export interface CoverFact {
  date: string;
  divisionId: string;
  subjectId: string | null;
  substituteId: string | null;
  cover: string;
  status: string;
}

/**
 * The teacher + division + subject pairs a person holds on a date: an allocation that covers the date, or a period of that division and
 * subject covered by the person on exactly that date. Each pair once (an allocation wins over a cover). The Syllabus flow (14c) reads the
 * same pairs.
 */
export function postablePairs(src: { allocations: readonly AllocationFact[]; covers: readonly CoverFact[] }, staffId: string, date: string): Pair[] {
  const out = new Map<string, Pair>();
  for (const a of src.allocations) {
    if (a.staffId === staffId && a.from <= date && (!a.to || a.to > date)) out.set(`${a.divisionId}|${a.subjectId}`, { divisionId: a.divisionId, subjectId: a.subjectId, cover: false });
  }
  for (const c of src.covers) {
    if (c.date !== date || c.substituteId !== staffId || c.cover !== 'Teacher' || c.status === 'Removed' || !c.subjectId) continue;
    const k = `${c.divisionId}|${c.subjectId}`;
    if (!out.has(k)) out.set(k, { divisionId: c.divisionId, subjectId: c.subjectId, cover: true });
  }
  return [...out.values()];
}

/** Whether a pair is one of the person's. */
export const holdsPair = (pairs: readonly Pair[], divisionId: string, subjectId: string): Pair | undefined => pairs.find((p) => p.divisionId === divisionId && p.subjectId === subjectId);
