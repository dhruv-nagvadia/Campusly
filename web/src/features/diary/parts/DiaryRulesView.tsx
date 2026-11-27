import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { DiaryRulesResultDto, NoteCategory } from '@/api/dto/diary';
import { useSaveDiaryRulesMutation } from '@/api/endpoints/diary';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Modal,
  PageHeader,
  Select,
  Switch,
  TextField,
  useToast,
} from '@/components/ui';
import { APPROVAL_CATEGORY_CHOICES, FILE_TYPE_CHOICES } from '@/domain/diary';
import { formatDateTime } from '@/lib/format';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../diaryRules.module.css';
import {
  NUMBER_HELPERS,
  NUMBER_KEYS,
  NUMBER_LABELS,
  rulesOf,
  rulesProblems,
  toDraft,
  type DiaryRulesDraft,
  type NumberKey,
} from './DiaryRulesDraft';
import { NoteTemplatesCard } from './NoteTemplatesCard';

const READ_ONLY_FALLBACK =
  'Only the Principal or the Administrative Officer can change these rules.';
const NOTES_INTRO = 'These settings decide who writes notes to parents and which notes are checked first.';
const APPLIES_AFTER = 'Changes apply to homework and notes written after you save.';
const BEHAVIOUR_HELPER =
  'On: Sent Appreciation notes give +1 and Behaviour notes -1, and only staff see the points. Off: no points are shown. Notes are never deleted by this switch.';
const KNOWN_FIELDS: readonly string[] = ['onlineFromClass', 'allowedTypes', 'noteWriters', 'approvalCategories', 'behaviourLogOn', ...NUMBER_KEYS];
const CATEGORY_LABEL: Record<NoteCategory, string> = {
  appreciation: 'Appreciation',
  academic: 'Academic',
  behaviour: 'Behaviour',
  health: 'Health',
  general: 'General',
};

const digits = (v: string): string => v.replace(/[^\d]/g, '');

/** Flow 14b-I, screen B15: the editable Diary rules, the saved summary and the Save row. */
export function DiaryRulesView({
  schoolId,
  data,
}: {
  schoolId: string;
  data: DiaryRulesResultDto;
}) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveDiaryRulesMutation();
  const [edit, setEdit] = useState<DiaryRulesDraft | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  // What the server returned after a save, shown until the refetch brings the same values (no flash of the old ones).
  const [fresh, setFresh] = useState<{
    from: DiaryRulesResultDto;
    result: DiaryRulesResultDto;
  } | null>(null);
  const base = fresh && fresh.from === data ? fresh.result : data;

  const baseDraft = toDraft(base.rules);
  const draft = edit ?? baseDraft;
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(baseDraft);
  const locked = !base.can.edit || saving;
  const reason = base.can.edit ? null : (base.readOnlyReason ?? READ_ONLY_FALLBACK);

  const blocker = useBlocker(dirty && !saving);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (patch: Partial<DiaryRulesDraft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };
  const errors: FormErrors = {
    ...serverErrors,
    ...(tried ? rulesProblems(base.rules, draft) : {}),
  };

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(rulesProblems(base.rules, draft)).length > 0) return focusFirstError();
    try {
      const result = await save({ schoolId, body: rulesOf(base.rules, draft) }).unwrap();
      setFresh({ from: data, result });
      setEdit(null);
      setTried(false);
      setServerErrors({});
      toast('Diary rules saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          const k = name.replace(/^rules\./, '');
          if (KNOWN_FIELDS.includes(k)) mapped[k] = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const discard = () => {
    setEdit(null);
    setTried(false);
    setServerErrors({});
    setFormError(null);
  };

  const numberBox = (k: NumberKey) => (
    <TextField
      key={k}
      label={NUMBER_LABELS[k]}
      required={k !== 'dailyLimit'}
      inputMode="numeric"
      autoComplete="off"
      value={draft[k]}
      onChange={(e) => change({ [k]: digits(e.target.value) })}
      disabled={locked}
      error={errors[k]}
      helper={NUMBER_HELPERS[k]}
    />
  );

  const tickType = (t: string, on: boolean) =>
    change({
      allowedTypes: FILE_TYPE_CHOICES.filter((x) =>
        x === t ? on : draft.allowedTypes.includes(x),
      ),
    });
  const tickCategory = (c: NoteCategory, on: boolean) => change({ approvalCategories: APPROVAL_CATEGORY_CHOICES.filter((x) => (x === c ? on : draft.approvalCategories.includes(x))) });

  return (
    <div className={styles.page}>
      <PageHeader
        title="Diary rules"
        subtitle="Set how homework works and how many files a teacher can attach."
      />
      {reason && <Alert tone="info">{reason}</Alert>}
      {!base.saved && (
        <Alert tone="warning" title="Using standard settings.">
          Save the rules to confirm them for your school.
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <form
        noValidate
        className={styles.page}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Card title="Homework">
          <div className={styles.fields}>
            <Select
              label="Students submit online from class"
              value={draft.onlineFromClass}
              onChange={(e) => change({ onlineFromClass: e.target.value })}
              disabled={locked}
              error={errors.onlineFromClass}
              options={[
                { value: 'off', label: 'Off' },
                ...Array.from({ length: 12 }, (_, i) => ({
                  value: String(i + 1),
                  label: `Class ${i + 1}`,
                })),
              ]}
              helper="Students of this class and above can submit homework online when the teacher ticks it. Off means every homework is done in the notebook."
            />
            {numberBox('homeworkFromClass')}
            {numberBox('dailyLimit')}
            {numberBox('noHomeworkDays')}
          </div>
        </Card>

        <Card title="Files">
          <div className={styles.stack}>
            <div className={styles.fields}>
              {numberBox('maxAttachments')}
              {numberBox('maxFileMb')}
              {numberBox('maxVoiceSec')}
            </div>
            <fieldset className={styles.group}>
              <legend className={styles.legend}>Allowed file types</legend>
              <ul className={styles.ticks}>
                {FILE_TYPE_CHOICES.map((t) => (
                  <li key={t}>
                    <Checkbox
                      label={t}
                      checked={draft.allowedTypes.includes(t)}
                      onChange={(e) => tickType(t, e.target.checked)}
                      disabled={locked}
                    />
                  </li>
                ))}
              </ul>
              {errors.allowedTypes && (
                <p role="alert" className={styles.fieldError}>
                  {errors.allowedTypes}
                </p>
              )}
            </fieldset>
          </div>
        </Card>

        <Card title="Notes to parents">
          <div className={styles.stack}>
            <p className={styles.muted}>{NOTES_INTRO}</p>
            <div className={styles.fields}>
              <Select
                label="Who may write notes"
                value={draft.noteWriters}
                onChange={(e) => change({ noteWriters: e.target.value === 'class_teachers_only' ? 'class_teachers_only' : 'all_subject_teachers' })}
                disabled={locked}
                error={errors.noteWriters}
                options={[
                  { value: 'all_subject_teachers', label: 'Every subject teacher' },
                  { value: 'class_teachers_only', label: 'Class teachers only' },
                ]}
                helper="The class teacher and the co-class teacher can always write a note about a child of their division."
              />
              {numberBox('notSeenDays')}
              {numberBox('maxStudentsPerNote')}
            </div>
            <fieldset className={styles.group}>
              <legend className={styles.legend}>Notes checked before the parent sees them</legend>
              <ul className={styles.ticks}>
                {APPROVAL_CATEGORY_CHOICES.map((c) => (
                  <li key={c}>
                    <Checkbox label={CATEGORY_LABEL[c]} checked={draft.approvalCategories.includes(c)} onChange={(e) => tickCategory(c, e.target.checked)} disabled={locked} />
                  </li>
                ))}
              </ul>
              <p className={styles.small}>Appreciation and General notes always go out at once.</p>
              {errors.approvalCategories && (
                <p role="alert" className={styles.fieldError}>
                  {errors.approvalCategories}
                </p>
              )}
            </fieldset>
            <Switch
              label="Behaviour log"
              checked={draft.behaviourLogOn}
              onChange={() => change({ behaviourLogOn: !draft.behaviourLogOn })}
              disabled={locked}
              helper={BEHAVIOUR_HELPER}
            />
          </div>
        </Card>

        <Card title="In short">
          <div className={styles.stack}>
            <ul className={styles.preview} aria-live="polite">
              {base.preview.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {dirty && <p className={styles.small}>This summary changes after you save.</p>}
          </div>
        </Card>

        <div className={styles.stack}>
          <div className={styles.buttons}>
            <Button type="submit" loading={saving} disabled={!base.can.edit || !dirty}>
              Save rules
            </Button>
            <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
              Discard changes
            </Button>
          </div>
          {reason && <p className={styles.small}>{reason}</p>}
          {dirty && <p className={styles.small}>You have changes that are not saved.</p>}
          <p className={styles.small}>{APPLIES_AFTER}</p>
          {base.updatedBy && base.updatedAt !== null && (
            <p
              className={styles.small}
            >{`Last saved by ${base.updatedBy}, ${formatDateTime(base.updatedAt)}.`}</p>
          )}
        </div>
      </form>

      <NoteTemplatesCard schoolId={schoolId} />

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the Diary rules are not saved."
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              Stay here
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Leave and discard
            </Button>
          </div>
        }
      />
    </div>
  );
}
