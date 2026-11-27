import type {
  LessonPlanChapterChoiceDto,
  LessonPlanFormLineDto,
  LessonPlanLineInputDto,
  LessonPlanLineDto,
  LessonPlanSaveInputDto,
  NoClassReason,
} from '@/api/dto/lessonPlans';

/** What the teacher has typed into one block of the form (c11). */
export interface BlockDraft {
  chapterId: string;
  topic: string;
  method: string;
  activity: string;
  homework: string;
  noClass: boolean;
  noClassReason: '' | NoClassReason;
}

export type BlockField = 'chapterId' | 'topic' | 'method' | 'activity' | 'homework' | 'noClassReason';

const TEXT_FIELDS: readonly BlockField[] = ['topic', 'method', 'activity', 'homework'];
const KNOWN_FIELDS: readonly BlockField[] = ['chapterId', 'topic', 'method', 'activity', 'homework', 'noClassReason'];

/** Messages keyed by `${lineKey}|${field}`. */
export type BlockErrors = Record<string, string>;
export const errorKey = (lineKey: string, field: BlockField): string => `${lineKey}|${field}`;

export const FIELD_LABEL: Record<'topic' | 'method' | 'activity' | 'homework', string> = {
  topic: 'Topic',
  method: 'Teaching method',
  activity: 'Activity or teaching aid',
  homework: 'Homework planned',
};

/** The block as the server sent it (a saved line, a suggestion or a copy). */
export const draftOfLine = (line: LessonPlanLineDto): BlockDraft => ({
  chapterId: line.chapterId ?? '',
  topic: line.topic,
  method: line.method,
  activity: line.activity,
  homework: line.homework,
  noClass: line.noClass,
  noClassReason: line.noClassReason ?? '',
});

export const sameDraft = (a: BlockDraft, b: BlockDraft): boolean =>
  a.chapterId === b.chapterId && a.topic === b.topic && a.method === b.method && a.activity === b.activity && a.homework === b.homework && a.noClass === b.noClass && a.noClassReason === b.noClassReason;

/**
 * The chapter was changed: the topic follows the chapter's next topic when it was empty or still holds the next topic of the earlier chapter
 * (a topic the teacher typed over is never replaced).
 */
export function pickChapter(line: LessonPlanFormLineDto, draft: BlockDraft, chapterId: string): BlockDraft {
  const before = line.chapters.find((c) => c.chapterId === draft.chapterId);
  const after = line.chapters.find((c) => c.chapterId === chapterId);
  const untouched = draft.topic.trim() === '' || (before !== undefined && draft.topic === before.nextTopic);
  return { ...draft, chapterId, topic: after && untouched ? after.nextTopic : draft.topic };
}

/** The Select text of a chapter: "Chapter 5. Linear equations (now)". */
export function chapterOptionLabel(c: LessonPlanChapterChoiceDto): string {
  const tag = c.isNow ? ' (now)' : c.status === 'done' ? ' (done)' : c.status === 'in_progress' ? ' (in progress)' : '';
  return `Chapter ${c.number}. ${c.name}${tag}`;
}

const tooLong = (text: string, max: number): string | null =>
  text.length > max ? `Use at most ${max} characters. You have ${text.length}.` : null;

/** A Draft is checked for length only; the server repeats the check. */
export function lengthProblems(lines: LessonPlanFormLineDto[], drafts: Record<string, BlockDraft>, max: number): BlockErrors {
  const out: BlockErrors = {};
  for (const line of lines) {
    const d = drafts[line.key];
    if (!d) continue;
    for (const f of TEXT_FIELDS) {
      const msg = tooLong(d[f], max);
      if (msg) out[errorKey(line.key, f)] = msg;
    }
  }
  return out;
}

/** What Submit needs: topic and method on every block that has class, a chapter when the line asks for one, a reason on "No class" blocks. */
export function submitProblems(lines: LessonPlanFormLineDto[], drafts: Record<string, BlockDraft>, max: number): BlockErrors {
  const out = lengthProblems(lines, drafts, max);
  for (const line of lines) {
    const d = drafts[line.key];
    if (!d) continue;
    if (d.noClass) {
      if (d.noClassReason === '') out[errorKey(line.key, 'noClassReason')] = 'Choose a reason.';
      continue;
    }
    if (line.chapterRequired && d.chapterId === '') out[errorKey(line.key, 'chapterId')] = 'Choose the chapter.';
    if (d.topic.trim() === '') out[errorKey(line.key, 'topic')] = 'Write the topic.';
    if (d.method.trim() === '') out[errorKey(line.key, 'method')] = 'Write the teaching method.';
  }
  return out;
}

/** The body of `PUT /lesson-plans/mine`: every block of the form, in the form's order. */
export function toSaveInput(week: string, lines: LessonPlanFormLineDto[], drafts: Record<string, BlockDraft>, submit: boolean, clientRequestId: string): LessonPlanSaveInputDto {
  const out: LessonPlanLineInputDto[] = lines.map((line) => {
    const d = drafts[line.key] ?? draftOfLine(line);
    return {
      divisionId: line.divisionId,
      subjectId: line.subjectId,
      chapterId: d.chapterId === '' ? null : d.chapterId,
      topic: d.topic.trim(),
      method: d.method.trim(),
      activity: d.activity.trim(),
      homework: d.homework.trim(),
      noClass: d.noClass,
      noClassReason: d.noClass && d.noClassReason !== '' ? d.noClassReason : null,
    };
  });
  return { week, lines: out, submit, clientRequestId };
}

/**
 * Server `fields` such as `lines.2.topic` (the position in the sent lines) mapped back to the block. Anything else (`week`, `form`, an unknown
 * field) comes back in `rest` for the alert above the form.
 */
export function fieldErrors(fields: Record<string, string>, lines: LessonPlanFormLineDto[]): { errors: BlockErrors; rest: string[] } {
  const errors: BlockErrors = {};
  const rest: string[] = [];
  for (const [path, message] of Object.entries(fields)) {
    const m = /^lines\.(\d+)\.(\w+)$/.exec(path);
    const line = m ? lines[Number(m[1])] : undefined;
    const field = m?.[2];
    if (line && field && (KNOWN_FIELDS as readonly string[]).includes(field)) errors[errorKey(line.key, field as BlockField)] = message;
    else rest.push(message);
  }
  return { errors, rest };
}

/** "Copy last week": the lines of the copy answer become the drafts of the blocks of the form that has the same key. */
export function copiedDrafts(copy: LessonPlanLineDto[], lines: LessonPlanFormLineDto[]): Record<string, BlockDraft> {
  const out: Record<string, BlockDraft> = {};
  for (const c of copy) if (lines.some((l) => l.key === c.key)) out[c.key] = draftOfLine(c);
  return out;
}

/** The drafts of all blocks: what was typed, else what the server sent. */
export function draftsOf(lines: LessonPlanFormLineDto[], edits: Record<string, BlockDraft>): Record<string, BlockDraft> {
  const out: Record<string, BlockDraft> = {};
  for (const l of lines) out[l.key] = edits[l.key] ?? draftOfLine(l);
  return out;
}

/** True when any block differs from what the server sent. */
export const isDirty = (lines: LessonPlanFormLineDto[], drafts: Record<string, BlockDraft>): boolean =>
  lines.some((l) => {
    const d = drafts[l.key];
    return d !== undefined && !sameDraft(d, draftOfLine(l));
  });

export const counterText = (text: string, max: number): string => `${text.length} of ${max} characters`;
