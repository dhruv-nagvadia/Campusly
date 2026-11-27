import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MarksSettingsDto } from '@/api/dto/marks';
import { useGetMarksSettingsQuery, useSaveMarksSettingsMutation } from '@/api/endpoints/marks';
import { Alert, Button, Checkbox, PageHeader, Select, Switch, TextField, useToast } from '@/components/ui';
import {
  MARKS_GRACE_LIMIT_MAX,
  MARKS_GRACE_LIMIT_MIN,
  MARKS_GRACE_STAFF_MAX,
  MARKS_GRACE_SUBJECTS_MAX,
  MARKS_GRACE_SUBJECTS_MIN,
  MARKS_SETTINGS_DEFAULTS,
  marksSettingsPreview,
  marksSettingsProblems,
  type MarksSettingsValues,
} from '@/domain/marks';
import { EXAM_TYPE_LABELS, EXAM_TYPES, type ExamType } from '@/domain/exams';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { stamp } from '../marksGridUi';
import { isRefused, MarksQueryState } from '../parts/MarksQueryState';
import { MarksTabs } from '../parts/MarksTabs';
import page from '../marks.module.css';
import styles from '../marksLock.module.css';

/** The form as typed: numbers stay text until saved so a half-typed value shows its own sentence. */
interface Form {
  halfMarks: boolean;
  lockClassByClass: boolean;
  graceLimit: string;
  graceSubjectsMax: string;
  graceGivenBy: MarksSettingsValues['graceGivenBy'];
  graceStaffIds: string[];
  graceExamTypes: ExamType[];
  graceShownToParents: boolean;
  flagBelowPercent: string;
  reminderTime: string;
}

const toForm = (v: MarksSettingsValues): Form => ({
  halfMarks: v.halfMarks,
  lockClassByClass: v.lockClassByClass,
  graceLimit: String(v.graceLimit),
  graceSubjectsMax: v.graceSubjectsMax === null ? '' : String(v.graceSubjectsMax),
  graceGivenBy: v.graceGivenBy,
  graceStaffIds: v.graceStaffIds,
  graceExamTypes: v.graceExamTypes,
  graceShownToParents: v.graceShownToParents,
  flagBelowPercent: String(v.flagBelowPercent),
  reminderTime: v.reminderTime,
});

const num = (s: string): number => (s.trim() === '' ? Number.NaN : Number(s));

const toValues = (f: Form): MarksSettingsValues => ({
  halfMarks: f.halfMarks,
  mlExHandling: 'left_out',
  lockClassByClass: f.lockClassByClass,
  graceLimit: num(f.graceLimit),
  graceSubjectsMax: f.graceSubjectsMax === '' ? null : num(f.graceSubjectsMax),
  graceGivenBy: f.graceGivenBy,
  graceStaffIds: f.graceGivenBy === 'principal_only' ? [] : f.graceStaffIds,
  graceExamTypes: f.graceExamTypes,
  graceShownToParents: f.graceShownToParents,
  flagBelowPercent: num(f.flagBelowPercent),
  reminderTime: f.reminderTime,
});

/** Flow 15b-2, screen b13 (route `/schools/:schoolId/exams/marks/settings`): grace, half marks, lock by class, the Check flag and the reminder time. The Principal edits; the exam cell reads. */
export function MarksSettingsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Marks settings');
  const { data, isLoading, error, refetch } = useGetMarksSettingsQuery({ schoolId });
  return (
    <div className={page.page}>
      <PageHeader title="Marks settings" subtitle="How marks entry, grace and reminders work in this school." />
      <MarksTabs schoolId={schoolId} current="settings" />
      <MarksQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && !isRefused(error) && <SettingsForm key={`${data.updatedAt ?? 0}`} schoolId={schoolId} data={data} />}
      </MarksQueryState>
    </div>
  );
}

function SettingsForm({ schoolId, data }: { schoolId: string; data: MarksSettingsDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveMarksSettingsMutation();
  const [form, setForm] = useState<Form>(() => toForm(data.values));
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const editable = data.can.edit;
  const reason = data.can.reason ?? data.readOnlyReason;
  const known = new Set(data.staffChoices.map((s) => s.id));
  const values = toValues(form);
  const problems = marksSettingsProblems(values, known);
  const hasProblem = Object.keys(problems).length > 0;
  const dirty = JSON.stringify(values) !== JSON.stringify(data.values);
  const dirtyRaw = JSON.stringify(form) !== JSON.stringify(toForm(data.values));
  const names = values.graceStaffIds.map((id) => data.staffChoices.find((s) => s.id === id)?.name).filter((n): n is string => !!n);
  const preview = hasProblem ? data.preview : marksSettingsPreview(values, names);
  const err = (k: string): string | undefined => problems[k] ?? serverFields[k];
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setServerFields({});
    setNotice(null);
    setForm((f) => ({ ...f, [k]: v }));
  };
  const toggle = <T extends string>(list: T[], v: T, on: boolean): T[] => (on ? [...list, v] : list.filter((x) => x !== v));

  const submit = async () => {
    setNotice(null);
    setServerFields({});
    const { mlExHandling: _ignored, ...body } = values;
    void _ignored;
    try {
      const res = await save({ schoolId, body: { values: body } }).unwrap();
      toast(res.message);
    } catch (e) {
      if (isApiError(e) && e.data.fields) setServerFields(e.data.fields);
      setNotice(errorMessage(e));
    }
  };

  const off = !editable;
  const namedOn = form.graceGivenBy === 'principal_and_named';

  return (
    <form
      className={cn(page.screenPart)}
      onSubmit={(e) => {
        e.preventDefault();
        if (editable && dirty && !hasProblem) void submit();
      }}
      noValidate
    >
      {reason && <Alert tone="info">{reason}</Alert>}
      {notice && <Alert tone="danger">{notice}</Alert>}
      <div className={styles.settingsGrid}>
        <div className={page.screenPart}>
          <section className={styles.section} aria-label="Marks entry">
            <h2 className={styles.sectionHead}>Marks entry</h2>
            <Switch label="Allow half marks" checked={form.halfMarks} disabled={off} onChange={(e) => set('halfMarks', e.target.checked)} helper="On: a typed 35.3 becomes 35.5. Off: only whole numbers are accepted." />
            <Switch
              label="Lock one class at a time"
              checked={form.lockClassByClass}
              disabled={off}
              onChange={(e) => set('lockClassByClass', e.target.checked)}
              helper="Off: the exam cell locks the whole exam once every class is ready."
            />
            <div className={styles.fieldRow}>
              <TextField
                label="Check flag below (percent)"
                inputMode="numeric"
                value={form.flagBelowPercent}
                disabled={off}
                onChange={(e) => set('flagBelowPercent', e.target.value)}
                error={err('flagBelowPercent')}
                helper="A sheet gets a Check flag when more than this share of students are below the pass mark."
              />
              <TextField label="Reminder time" type="time" value={form.reminderTime} disabled={off} onChange={(e) => set('reminderTime', e.target.value)} error={err('reminderTime')} helper="Reminders go out at this time on school days." />
            </div>
          </section>

          <section className={styles.section} aria-label="Grace marks">
            <h2 className={styles.sectionHead}>Grace marks</h2>
            <div className={styles.fieldRow}>
              <TextField
                label="Grace limit (marks)"
                inputMode="numeric"
                value={form.graceLimit}
                disabled={off}
                onChange={(e) => set('graceLimit', e.target.value)}
                error={err('graceLimit')}
                helper={`${MARKS_GRACE_LIMIT_MIN} to ${MARKS_GRACE_LIMIT_MAX}. 0 switches grace off.`}
              />
              <Select
                label="Subjects per student"
                value={form.graceSubjectsMax}
                disabled={off}
                onChange={(e) => set('graceSubjectsMax', e.target.value)}
                error={err('graceSubjectsMax')}
                options={[{ value: '', label: 'No limit' }, ...Array.from({ length: MARKS_GRACE_SUBJECTS_MAX - MARKS_GRACE_SUBJECTS_MIN + 1 }, (_, i) => ({ value: String(i + MARKS_GRACE_SUBJECTS_MIN), label: String(i + MARKS_GRACE_SUBJECTS_MIN) }))]}
              />
            </div>
            <fieldset className={styles.checkGroup}>
              <legend className={styles.checkLegend}>Exam types that can get grace</legend>
              {EXAM_TYPES.map((t) => (
                <Checkbox key={t} label={EXAM_TYPE_LABELS[t]} checked={form.graceExamTypes.includes(t)} disabled={off} onChange={(e) => set('graceExamTypes', toggle(form.graceExamTypes, t, e.target.checked))} />
              ))}
              {err('graceExamTypes') && <p className={page.danger}>{err('graceExamTypes')}</p>}
            </fieldset>
            <Select
              label="Who gives grace"
              value={form.graceGivenBy}
              disabled={off}
              onChange={(e) => set('graceGivenBy', e.target.value as Form['graceGivenBy'])}
              error={err('graceGivenBy')}
              options={[
                { value: 'principal_only', label: 'Only the Principal' },
                { value: 'principal_and_named', label: 'The Principal and named staff' },
              ]}
            />
            {namedOn && (
              <fieldset className={styles.checkGroup}>
                <legend className={styles.checkLegend}>{`Named staff (up to ${MARKS_GRACE_STAFF_MAX})`}</legend>
                {data.staffChoices.map((s) => {
                  const on = form.graceStaffIds.includes(s.id);
                  const full = !on && form.graceStaffIds.length >= MARKS_GRACE_STAFF_MAX;
                  return (
                    <Checkbox
                      key={s.id}
                      label={`${s.name}, ${s.roleText}`}
                      checked={on}
                      disabled={off || full}
                      helper={full ? `At most ${MARKS_GRACE_STAFF_MAX} people.` : undefined}
                      onChange={(e) => set('graceStaffIds', toggle(form.graceStaffIds, s.id, e.target.checked))}
                    />
                  );
                })}
                {err('graceStaffIds') && <p className={page.danger}>{err('graceStaffIds')}</p>}
              </fieldset>
            )}
            <Switch
              label="Parents see that grace was given"
              checked={form.graceShownToParents}
              disabled={off}
              onChange={(e) => set('graceShownToParents', e.target.checked)}
              helper="Off: parents see the final mark only."
            />
          </section>

          <div className={styles.formButtons}>
            <Button type="submit" loading={saving} disabled={!editable || !dirty || hasProblem} title={editable ? undefined : (reason ?? undefined)}>
              Save settings
            </Button>
            <Button type="button" variant="secondary" disabled={!editable || saving || !dirtyRaw} onClick={() => setForm(toForm(data.values))}>
              Undo changes
            </Button>
            <Button type="button" variant="secondary" disabled={!editable || saving} onClick={() => setForm(toForm(MARKS_SETTINGS_DEFAULTS))}>
              Use the defaults
            </Button>
          </div>
          {data.updatedByName && data.updatedAt !== null && <p className={page.small}>{`Last saved by ${data.updatedByName}, ${stamp(data.updatedAt)}.`}</p>}
        </div>

        <aside className={styles.previewBox} aria-label="What these settings mean">
          <h2 className={styles.sectionHead}>What this means</h2>
          <ul className={styles.previewList}>
            {preview.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {hasProblem && <p className={page.small}>Fix the marked fields to see the new preview.</p>}
          <p className={page.small}>A change never alters grace already given. Each grace keeps the limit and pass mark of its day.</p>
        </aside>
      </div>
    </form>
  );
}
