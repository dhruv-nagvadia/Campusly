import type { ExamOptionsDto } from '@/api/dto/exams';
import { Alert, Card, Checkbox, Select, TextField } from '@/components/ui';
import { EXAM_TYPE_HAS_DATES, EXAM_TYPE_HELP, EXAM_TYPE_LABELS, EXAM_TYPES, type ExamType } from '@/domain/exams';
import { digitsOnly } from '../examsUi';
import type { FormDraft } from './examDraft';
import styles from '../examSetup.module.css';
import page from '../exams.module.css';

interface Props {
  draft: FormDraft;
  errors: Record<string, string>;
  options: ExamOptionsDto;
  /** Every box is disabled (read only): the reason is shown at the top of the page. */
  disabled: boolean;
  /** Marks entry started: only name and dates may change. */
  structLocked: boolean;
  lockText: string | null;
  onChange: (patch: Partial<FormDraft>) => void;
  onToggleClass: (classId: string, on: boolean) => void;
}

/** a2 card 1: name, type, term, exam group, classes, dates and the default maximum. */
export function ExamForm({ draft, errors, options, disabled, structLocked, lockText, onChange, onToggleClass }: Props) {
  const struct = disabled || structLocked;
  const lockHelper = structLocked && !disabled ? (lockText ?? undefined) : undefined;
  const group = options.groups.find((g) => g.id === draft.groupId);
  const term = options.terms.find((t) => t.id === draft.termId);
  const hasDates = EXAM_TYPE_HAS_DATES[draft.type];
  const outsideTerm = !!term && ((draft.from && (draft.from < term.start || draft.from > term.end)) || (draft.to && (draft.to < term.start || draft.to > term.end)));

  return (
    <Card title="Exam">
      <div className={page.stack}>
        <div className={page.fields}>
          <TextField
            label="Name"
            required
            className={page.span}
            value={draft.name}
            maxLength={80}
            autoComplete="off"
            disabled={disabled}
            onChange={(e) => onChange({ name: e.target.value })}
            error={errors.name}
          />
          <Select
            label="Type"
            required
            value={draft.type}
            disabled={struct}
            onChange={(e) => onChange({ type: e.target.value as ExamType })}
            options={EXAM_TYPES.map((t) => ({ value: t, label: EXAM_TYPE_LABELS[t] }))}
            helper={lockHelper ?? EXAM_TYPE_HELP[draft.type]}
            error={errors.type}
          />
          <Select
            label="Term"
            required
            value={draft.termId}
            placeholder="Choose a term"
            disabled={struct}
            onChange={(e) => onChange({ termId: e.target.value })}
            options={options.terms.map((t) => ({ value: t.id, label: t.name }))}
            helper={lockHelper}
            error={errors.termId}
          />
          <Select
            label="Exam group"
            required
            value={draft.groupId}
            placeholder="Choose an exam group"
            disabled={struct}
            onChange={(e) => onChange({ groupId: e.target.value, classIds: [] })}
            options={options.groups.map((g) => ({ value: g.id, label: g.noFormalExams ? `${g.name} (no formal exams)` : g.name, disabled: g.noFormalExams }))}
            helper={lockHelper ?? 'Changing the group clears the classes.'}
            error={errors.groupId}
          />
          <TextField
            label="Default maximum"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.defaultMax}
            disabled={struct}
            onChange={(e) => onChange({ defaultMax: digitsOnly(e.target.value) })}
            helper={lockHelper ?? 'New papers start with this maximum.'}
            error={errors.defaultMax}
          />
        </div>

        <fieldset className={page.group} aria-describedby={errors.classIds ? 'exam-classes-error' : undefined}>
          <legend className={page.legend}>Classes</legend>
          {!group && <p className={page.small}>Choose an exam group to see its classes.</p>}
          {group && (
            <ul className={styles.classTicks}>
              {group.classes.map((c) => (
                <li key={c.id}>
                  <Checkbox
                    label={c.label}
                    checked={draft.classIds.includes(c.id)}
                    disabled={struct || !c.inScope}
                    helper={!c.inScope ? 'This class is outside your section.' : undefined}
                    onChange={(e) => onToggleClass(c.id, e.target.checked)}
                    aria-invalid={errors.classIds ? true : undefined}
                  />
                </li>
              ))}
            </ul>
          )}
          {structLocked && !disabled && lockText && <p className={page.small}>{lockText}</p>}
          {errors.classIds && (
            <p id="exam-classes-error" role="alert" className={page.danger}>
              {errors.classIds}
            </p>
          )}
        </fieldset>

        {hasDates ? (
          <div className={page.stack}>
            <div className={page.fields}>
              <TextField label="First date" required type="date" value={draft.from} disabled={disabled} onChange={(e) => onChange({ from: e.target.value })} error={errors.from} />
              <TextField label="Last date" required type="date" min={draft.from || undefined} value={draft.to} disabled={disabled} onChange={(e) => onChange({ to: e.target.value })} error={errors.to} />
            </div>
            {outsideTerm && term && <Alert tone="warning">{`These dates are outside ${term.name}.`}</Alert>}
          </div>
        ) : (
          <p className={page.muted}>No dates. Marks entry opens when the school decides.</p>
        )}
      </div>
    </Card>
  );
}
