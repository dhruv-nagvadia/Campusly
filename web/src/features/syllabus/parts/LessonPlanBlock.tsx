import type { LessonPlanFormLineDto, LessonPlanLimitsDto, NoClassReason } from '@/api/dto/lessonPlans';
import { Checkbox, Select, TextArea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { NO_CLASS_REASON_LABEL } from '../lessonPlanUi';
import { chapterOptionLabel, counterText, errorKey, FIELD_LABEL, type BlockDraft, type BlockErrors, type BlockField } from './lessonPlanDraft';
import { plannedText } from './progressUi';
import styles from '../lessonPlan.module.css';

interface Props {
  line: LessonPlanFormLineDto;
  draft: BlockDraft;
  errors: BlockErrors;
  limits: LessonPlanLimitsDto;
  /** The whole form is read only (the reason is shown in the banner and under the actions). */
  locked: boolean;
  onChange: (patch: Partial<BlockDraft>) => void;
  onPickChapter: (chapterId: string) => void;
}

const REASONS = Object.entries(NO_CLASS_REASON_LABEL).map(([value, label]) => ({ value, label }));

/** One block of the form: one division-subject, as a fieldset with its own legend. */
export function LessonPlanBlock({ line, draft, errors, limits, locked, onChange, onPickChapter }: Props) {
  const err = (f: BlockField) => errors[errorKey(line.key, f)];
  const off = locked || draft.noClass;
  const chapter = line.chapters.find((c) => c.chapterId === draft.chapterId);
  const title = `${line.divisionLabel} ${line.subjectName}${line.streamLabel ? ` (${line.streamLabel})` : ''}`;
  const meta = `${line.classLabel}, ${line.periods} ${line.periods === 1 ? 'period' : 'periods'} this week`;

  const chapterHelper = off
    ? undefined
    : [line.prefilled && chapter ? 'Suggested from your syllabus.' : '', chapter ? plannedText(chapter.plannedStart, chapter.plannedEnd) : ''].filter(Boolean).join(' ') || undefined;

  const text = (f: 'topic' | 'method' | 'activity' | 'homework', required: boolean) => (
    <TextArea
      label={FIELD_LABEL[f]}
      required={required && !draft.noClass}
      rows={f === 'topic' ? 3 : 2}
      value={draft[f]}
      disabled={off}
      error={err(f)}
      helper={counterText(draft[f], limits.textMax)}
      onChange={(e) => onChange({ [f]: e.target.value })}
      className={f === 'topic' || f === 'homework' ? styles.wide : undefined}
    />
  );

  return (
    <fieldset className={styles.block} data-testid={`lp-block-${line.key}`}>
      <legend className={styles.legend}>{title}</legend>
      <p className={styles.meta}>{meta}</p>

      <div className={styles.noClass}>
        <Checkbox
          label="No class this week"
          checked={draft.noClass}
          disabled={locked}
          onChange={(e) => onChange({ noClass: e.target.checked })}
          helper={draft.noClass ? 'No class this week. The fields are not needed.' : undefined}
        />
        {draft.noClass && (
          <Select
            label="Reason"
            required
            placeholder="Choose a reason"
            options={REASONS}
            value={draft.noClassReason}
            disabled={locked}
            error={err('noClassReason')}
            onChange={(e) => onChange({ noClassReason: e.target.value as NoClassReason })}
          />
        )}
      </div>

      <div className={styles.fields}>
        {line.syllabusState === 'published' && line.chapters.length > 0 ? (
          <Select
            label="Chapter"
            required={line.chapterRequired && !draft.noClass}
            placeholder="Choose the chapter"
            options={line.chapters.map((c) => ({ value: c.chapterId, label: chapterOptionLabel(c) }))}
            value={draft.chapterId}
            disabled={off}
            error={err('chapterId')}
            helper={chapterHelper}
            onChange={(e) => onPickChapter(e.target.value)}
            className={styles.wide}
          />
        ) : (
          <p className={cn(styles.hint, styles.wide)}>
            {line.syllabusState === 'published' ? 'This syllabus has no active chapters.' : 'The syllabus is not published yet.'}
          </p>
        )}
        {text('topic', true)}
        {text('method', true)}
        {text('activity', false)}
        {text('homework', false)}
      </div>
    </fieldset>
  );
}
