import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { SectionKey, SyllabusSettingsResultDto } from '@/api/dto/syllabus';
import { useSaveSyllabusSettingsMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, Card, Checkbox, Modal, PageHeader, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { focusFirstError, serverFields, type FormErrors } from '@/features/students/forms';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  FREQUENCY_LABELS,
  NUMBER_KEYS,
  NUMBER_LABELS,
  SCOPE_LABELS,
  SECTION_KEYS,
  SECTION_LABELS,
  SETTING_LIMITS,
  SETTINGS_SUBTITLE,
  settingsOf,
  settingsProblems,
  TIME_KEYS,
  TIME_LABELS,
  toDraft,
  WEEKDAYS,
  type NumberKey,
  type SettingsDraft,
  type TimeKey,
} from './SettingsDraft';
import styles from '../syllabusSettings.module.css';

const READ_ONLY_FALLBACK = 'Only the Principal changes the syllabus settings.';
const KNOWN_FIELDS: readonly string[] = ['lessonPlansFor', 'sections', 'planFrequency', 'dueDay', 'firstReminderDay', 'plannedFinish', ...TIME_KEYS, ...NUMBER_KEYS];

const digits = (v: string): string => v.replace(/[^\d]/g, '');
/** Only characters a time can hold get through; the format itself is checked on Save. */
const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

const NUMBER_HELPERS: Record<NumberKey, string> = {
  teacherLagLevel: 'A teacher is told when a subject is this many chapters behind the plan.',
  principalLagLevel: 'The Principal is told when a subject is this many chapters behind.',
  alertRepeatDays: 'The same lag is not alerted again for this long unless it grows.',
  backDateDays: 'A teacher may enter a completion date up to this many days ago.',
};
const TIME_HELPERS: Record<TimeKey, string> = {
  dueTime: 'As HH:MM, for example 18:00.',
  firstReminderTime: 'As HH:MM. Teachers who have not sent the plan are reminded.',
  secondReminderTime: 'As HH:MM, on the due day.',
  dailyCheckTime: 'As HH:MM. Lag is checked once on every working day at this time.',
};

const WEEKDAY_OPTIONS = WEEKDAYS.map((name, i) => ({ value: String(i + 1), label: name }));

/** Flow 14c-1, screen c13: the editable settings form, the saved summary and the Save row. */
export function SettingsView({ schoolId, data }: { schoolId: string; data: SyllabusSettingsResultDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveSyllabusSettingsMutation();
  const [edit, setEdit] = useState<SettingsDraft | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState<string | null>(null);
  // What the server returned after a save, shown until the refetch brings the same values (no flash of the old ones).
  const [fresh, setFresh] = useState<{ from: SyllabusSettingsResultDto; result: SyllabusSettingsResultDto } | null>(null);
  const base = fresh && fresh.from === data ? fresh.result : data;

  const baseDraft = toDraft(base.settings);
  const draft = edit ?? baseDraft;
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(baseDraft);
  const locked = !base.can.edit || saving;
  const reason = base.can.edit ? null : (base.readOnlyReason ?? READ_ONLY_FALLBACK);
  const yearText = `${formatDate(base.yearStart)} and ${formatDate(base.yearEnd)}`;

  const blocker = useBlocker(dirty && !saving);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (patch: Partial<SettingsDraft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };
  const tick = (section: SectionKey, on: boolean) => change({ sections: SECTION_KEYS.filter((s) => (s === section ? on : draft.sections.includes(s))) });

  const errors: FormErrors = { ...serverErrors, ...(tried ? settingsProblems(draft, base.yearStart, base.yearEnd, yearText) : {}) };

  const submit = async (confirm: boolean) => {
    setTried(true);
    setFormError(null);
    if (Object.keys(settingsProblems(draft, base.yearStart, base.yearEnd, yearText)).length > 0) {
      setConfirmText(null);
      return focusFirstError();
    }
    try {
      const result = await save({ schoolId, body: { ...settingsOf(draft), ...(confirm ? { confirm: true } : {}) } }).unwrap();
      setFresh({ from: data, result });
      setEdit(null);
      setTried(false);
      setServerErrors({});
      setConfirmText(null);
      toast('Syllabus settings saved');
    } catch (e) {
      setConfirmText(null);
      if (errorCode(e) === 'CONFIRM_REQUIRED') return setConfirmText(errorMessage(e));
      if (errorCode(e) === 'FREQUENCY_NOT_AVAILABLE') return setServerErrors({ planFrequency: errorMessage(e) });
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          if (KNOWN_FIELDS.includes(name)) mapped[name] = msg;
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
      required
      inputMode="numeric"
      autoComplete="off"
      value={draft[k]}
      onChange={(e) => change({ [k]: digits(e.target.value) })}
      disabled={locked}
      error={errors[k]}
      helper={`${NUMBER_HELPERS[k]} ${SETTING_LIMITS[k].min} to ${SETTING_LIMITS[k].max}.`}
    />
  );
  const timeBox = (k: TimeKey) => (
    <TextField
      key={k}
      label={TIME_LABELS[k]}
      required
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:MM"
      value={draft[k]}
      onChange={(e) => change({ [k]: timeText(e.target.value) })}
      disabled={locked}
      error={errors[k]}
      helper={TIME_HELPERS[k]}
    />
  );

  const sectionsOn = draft.lessonPlansFor === 'sections';

  return (
    <div className={styles.page}>
      <PageHeader title="Syllabus settings" subtitle={SETTINGS_SUBTITLE} />
      {reason && <Alert tone="info">{reason}</Alert>}
      {!base.saved && (
        <Alert tone="warning" title="Using standard settings.">
          Save the settings to confirm them for your school.
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <form
        noValidate
        className={styles.page}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        <Card title="Lesson plans">
          <div className={styles.stack}>
            <RadioGroup legend="Who sends a lesson plan" error={errors.lessonPlansFor}>
              {(Object.keys(SCOPE_LABELS) as SettingsDraft['lessonPlansFor'][]).map((k) => (
                <Radio key={k} name="lessonPlansFor" label={SCOPE_LABELS[k]} checked={draft.lessonPlansFor === k} onChange={() => change({ lessonPlansFor: k })} disabled={locked} />
              ))}
            </RadioGroup>
            <p className={styles.small}>Teachers with no subject allotted are never asked.</p>
            <fieldset className={styles.group} aria-describedby={errors.sections ? 'sections-error' : undefined}>
              <legend className={styles.legend}>Sections that send a lesson plan</legend>
              <ul className={styles.ticks}>
                {SECTION_KEYS.map((s) => (
                  <li key={s}>
                    <Checkbox label={SECTION_LABELS[s]} checked={draft.sections.includes(s)} onChange={(e) => tick(s, e.target.checked)} disabled={locked || !sectionsOn} aria-invalid={errors.sections ? true : undefined} />
                  </li>
                ))}
              </ul>
              {errors.sections ? (
                <p id="sections-error" role="alert" className={styles.groupError}>
                  {errors.sections}
                </p>
              ) : (
                !sectionsOn && <p className={styles.small}>Used only for Selected sections.</p>
              )}
            </fieldset>
            <RadioGroup legend="How often" error={errors.planFrequency}>
              {(Object.keys(FREQUENCY_LABELS) as SettingsDraft['planFrequency'][]).map((k) => (
                <Radio
                  key={k}
                  name="planFrequency"
                  label={FREQUENCY_LABELS[k]}
                  checked={draft.planFrequency === k}
                  onChange={() => change({ planFrequency: k })}
                  disabled={locked || (k === 'chapter' && draft.planFrequency !== 'chapter')}
                  helper={k === 'chapter' && draft.planFrequency !== 'chapter' ? 'Not available yet.' : undefined}
                />
              ))}
            </RadioGroup>
            <div className={styles.fields}>
              <Select label="Due day" value={draft.dueDay} onChange={(e) => change({ dueDay: e.target.value })} disabled={locked} options={WEEKDAY_OPTIONS} helper="The plan for the coming week is due on this day." error={errors.dueDay} />
              {timeBox('dueTime')}
            </div>
          </div>
        </Card>

        <Card title="Reminders">
          <div className={styles.fields}>
            <Select label="First reminder day" value={draft.firstReminderDay} onChange={(e) => change({ firstReminderDay: e.target.value })} disabled={locked} options={WEEKDAY_OPTIONS} helper="Usually the day before the due day." error={errors.firstReminderDay} />
            {timeBox('firstReminderTime')}
            {timeBox('secondReminderTime')}
          </div>
        </Card>

        <Card title="Behind the plan">
          <div className={styles.fields}>
            {numberBox('teacherLagLevel')}
            {numberBox('principalLagLevel')}
            {numberBox('alertRepeatDays')}
            {timeBox('dailyCheckTime')}
          </div>
        </Card>

        <Card title="Dates">
          <div className={styles.fields}>
            <div className={styles.stack}>
              <TextField
                label="Planned finish date"
                required
                type="date"
                value={draft.plannedFinish}
                min={base.yearStart}
                max={base.yearEnd}
                onChange={(e) => change({ plannedFinish: e.target.value })}
                disabled={locked}
                error={errors.plannedFinish}
                helper='"Spread evenly" ends on this date. It is one date for the whole school.'
              />
              {base.plannedFinishDefault !== draft.plannedFinish && !locked && (
                <Button className={styles.linkButton} size="sm" variant="ghost" onClick={() => change({ plannedFinish: base.plannedFinishDefault })}>
                  {`Use the usual date (${formatDate(base.plannedFinishDefault)})`}
                </Button>
              )}
            </div>
            {numberBox('backDateDays')}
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
              Save settings
            </Button>
            <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
              Discard changes
            </Button>
          </div>
          {reason && <p className={styles.small}>{reason}</p>}
          {dirty && <p className={styles.small}>You have changes that are not saved.</p>}
          <p className={styles.small}>Changes take effect from the next daily check.</p>
          {base.updatedBy && base.updatedAt !== null && <p className={styles.small}>{`Last saved by ${base.updatedBy}, ${formatDateTime(base.updatedAt)}.`}</p>}
        </div>
      </form>

      <Modal
        open={confirmText !== null}
        onClose={() => setConfirmText(null)}
        title="Save these settings?"
        description={confirmText ?? undefined}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => setConfirmText(null)} disabled={saving}>
              Keep editing
            </Button>
            <Button loading={saving} onClick={() => void submit(true)}>
              Save anyway
            </Button>
          </div>
        }
      />

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the syllabus settings are not saved."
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
