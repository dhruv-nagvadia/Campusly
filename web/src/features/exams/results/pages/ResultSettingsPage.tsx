import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ResultSettingsDto } from '@/api/dto/results';
import { useGetResultSettingsQuery, useSaveResultSettingsMutation } from '@/api/endpoints/results';
import { Alert, Button, PageHeader, Radio, RadioGroup, Select, Switch, TextField, useToast } from '@/components/ui';
import {
  ACK_REMIND_DAYS_MAX,
  ACK_REMIND_DAYS_MIN,
  RECHECK_REPLY_DAYS_MAX,
  RECHECK_REPLY_DAYS_MIN,
  RECHECK_WINDOW_MAX,
  RECHECK_WINDOW_MIN,
  RESULT_GROUP_MIN_HIGH,
  RESULT_GROUP_MIN_LOW,
  RESULT_RANK_NOTE,
  RESULT_SETTINGS_DEFAULTS,
  RESULT_SHOW_LABELS,
  RESULT_SHOW_MODES,
  RESULTS_TEXTS,
  resultSettingsPreview,
  resultSettingsProblems,
  type ResultSettingsValues,
  type ResultShow,
} from '@/domain/results';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { useLeaveGuard } from '../../parts/LeaveGuard';
import { isRefused, ResultsQueryState } from '../parts/ResultsQueryState';
import { ResultsTabs } from '../parts/ResultsTabs';
import { stamp } from '../resultsFormat';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

/** The form as typed: numbers stay text until saved so a half-typed value shows its own sentence. */
interface Form {
  show: ResultShow;
  classAverage: boolean;
  highestMarks: boolean;
  rank: boolean;
  answerSheets: boolean;
  approvalRequired: boolean;
  recheckWindowDays: string;
  recheckReplyDays: string;
  studentFromClass: ResultSettingsValues['studentFromClass'];
  ackReminderAfterDays: string;
  groupMin: string;
  trusteeSeesStudents: boolean;
}

const toForm = (v: ResultSettingsValues): Form => ({
  show: v.show,
  classAverage: v.classAverage,
  highestMarks: v.highestMarks,
  rank: v.rank,
  answerSheets: v.answerSheets,
  approvalRequired: v.approvalRequired,
  recheckWindowDays: String(v.recheckWindowDays),
  recheckReplyDays: String(v.recheckReplyDays),
  studentFromClass: v.studentFromClass,
  ackReminderAfterDays: String(v.ackReminderAfterDays),
  groupMin: String(v.groupMin),
  trusteeSeesStudents: v.trusteeSeesStudents,
});

const num = (s: string): number => (s.trim() === '' ? Number.NaN : Number(s));

const toValues = (f: Form): ResultSettingsValues => ({
  show: f.show,
  classAverage: f.classAverage,
  highestMarks: f.highestMarks,
  rank: f.rank,
  answerSheets: f.answerSheets,
  approvalRequired: f.approvalRequired,
  recheckWindowDays: num(f.recheckWindowDays),
  recheckReplyDays: num(f.recheckReplyDays),
  studentFromClass: f.studentFromClass,
  ackReminderAfterDays: num(f.ackReminderAfterDays),
  groupMin: num(f.groupMin),
  trusteeSeesStudents: f.trusteeSeesStudents,
});

/** Flow 15c-1, screen c3 (route `/schools/:schoolId/exams/results/settings`): what a family sees in a result, the re-check window, reminders and the Student app start class. The Principal edits; the exam cell reads. */
export function ResultSettingsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('What parents see');
  const { data, isLoading, error, refetch } = useGetResultSettingsQuery({ schoolId });
  return (
    <div className={page.page}>
      <PageHeader title="What parents see" subtitle="A change applies to results opened from now on." />
      <ResultsTabs schoolId={schoolId} current="settings" />
      <ResultsQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && !isRefused(error) && <SettingsForm key={`${data.updatedAt ?? 0}`} schoolId={schoolId} data={data} />}
      </ResultsQueryState>
    </div>
  );
}

function SettingsForm({ schoolId, data }: { schoolId: string; data: ResultSettingsDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveResultSettingsMutation();
  const [form, setForm] = useState<Form>(() => toForm(data.values));
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const editable = data.can.edit;
  const reason = editable ? null : (data.can.reason ?? data.readOnlyReason ?? RESULTS_TEXTS.principalOnlySettings);
  const values = toValues(form);
  const problems = resultSettingsProblems(values, data.classChoices.map((c) => c.key));
  const hasProblem = Object.keys(problems).length > 0;
  const dirty = JSON.stringify(toForm(data.values)) !== JSON.stringify(form);
  const preview = hasProblem ? data.preview : resultSettingsPreview(values);
  const err = (k: string): string | undefined => problems[k] ?? serverFields[k];
  const guard = useLeaveGuard(dirty && editable, saving);
  const off = !editable;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setServerFields({});
    setNotice(null);
    setForm((f) => ({ ...f, [k]: v }));
  };

  const submit = async () => {
    setNotice(null);
    setServerFields({});
    try {
      const res = await save({ schoolId, body: { values } }).unwrap();
      guard.allow();
      toast(res.message);
    } catch (e) {
      if (isApiError(e) && e.data.fields) setServerFields(e.data.fields);
      setNotice(errorMessage(e));
    }
  };

  return (
    <form
      className={page.screenPart}
      onSubmit={(e) => {
        e.preventDefault();
        if (editable && !hasProblem) void submit();
      }}
      noValidate
    >
      {reason && <Alert tone="info">{reason}</Alert>}
      {notice && <Alert tone="danger">{notice}</Alert>}
      <div className={styles.settingsGrid}>
        <div className={page.screenPart}>
          <section className={styles.section} aria-label="Marks and grades">
            <h2 className={styles.sectionHead}>What a result shows</h2>
            <RadioGroup legend="Show" error={err('show')}>
              {RESULT_SHOW_MODES.map((m) => (
                <Radio key={m} name="show" value={m} label={RESULT_SHOW_LABELS[m]} checked={form.show === m} disabled={off} onChange={() => set('show', m)} />
              ))}
            </RadioGroup>
            <Switch label="Class average" checked={form.classAverage} disabled={off} onChange={(e) => set('classAverage', e.target.checked)} helper="Shown per subject, without names, when the class has enough students." />
            <Switch label="Highest marks" checked={form.highestMarks} disabled={off} onChange={(e) => set('highestMarks', e.target.checked)} helper="The highest mark of the class per subject, without a name." />
            <Switch label="Rank" checked={form.rank} disabled={off} onChange={(e) => set('rank', e.target.checked)} helper={RESULT_RANK_NOTE} />
            <Switch label="Answer sheets" checked={form.answerSheets} disabled helper="Scanned answer sheets come later, with board results. This switch does nothing yet." />
            <TextField
              label="Smallest group for class figures (students)"
              inputMode="numeric"
              value={form.groupMin}
              disabled={off}
              onChange={(e) => set('groupMin', e.target.value)}
              error={err('groupMin')}
              helper={`${RESULT_GROUP_MIN_LOW} to ${RESULT_GROUP_MIN_HIGH}. Below this, the average and highest are hidden so a small class cannot expose a child.`}
            />
          </section>

          <section className={styles.section} aria-label="Publishing and re-checks">
            <h2 className={styles.sectionHead}>Publishing and re-checks</h2>
            <Switch
              label="Approval needed to publish"
              checked={form.approvalRequired}
              disabled={off}
              onChange={(e) => set('approvalRequired', e.target.checked)}
              helper="On: the exam cell sends a class for the Principal to approve. Off: the exam cell publishes at once."
            />
            <div className={styles.fieldRow}>
              <TextField
                label="Re-check window, days"
                inputMode="numeric"
                value={form.recheckWindowDays}
                disabled={off}
                onChange={(e) => set('recheckWindowDays', e.target.value)}
                error={err('recheckWindowDays')}
                helper={`${RECHECK_WINDOW_MIN} to ${RECHECK_WINDOW_MAX}. 0 switches re-check off.`}
              />
              <TextField
                label="Re-check reply, working days"
                inputMode="numeric"
                value={form.recheckReplyDays}
                disabled={off}
                onChange={(e) => set('recheckReplyDays', e.target.value)}
                error={err('recheckReplyDays')}
                helper={`${RECHECK_REPLY_DAYS_MIN} to ${RECHECK_REPLY_DAYS_MAX}. A request open longer is overdue.`}
              />
              <TextField
                label="Reminder after, days"
                inputMode="numeric"
                value={form.ackReminderAfterDays}
                disabled={off}
                onChange={(e) => set('ackReminderAfterDays', e.target.value)}
                error={err('ackReminderAfterDays')}
                helper={`${ACK_REMIND_DAYS_MIN} to ${ACK_REMIND_DAYS_MAX}. Remind works this many days after publishing.`}
              />
              <Select
                label="Students see results from"
                value={form.studentFromClass}
                disabled={off}
                onChange={(e) => set('studentFromClass', e.target.value as Form['studentFromClass'])}
                error={err('studentFromClass')}
                options={data.classChoices.map((c) => ({ value: c.key, label: c.label }))}
              />
            </div>
            <Switch
              label="Trustee sees students"
              checked={form.trusteeSeesStudents}
              disabled={off}
              onChange={(e) => set('trusteeSeesStudents', e.target.checked)}
              helper="Off: a Trustee reads the class summary only, never a single child."
            />
          </section>

          <div className={styles.formButtons}>
            <Button type="submit" loading={saving} disabled={!editable || hasProblem} title={editable ? undefined : (reason ?? undefined)}>
              Save
            </Button>
            <Button type="button" variant="secondary" disabled={!editable || saving} onClick={() => setForm(toForm(RESULT_SETTINGS_DEFAULTS))}>
              Reset to defaults
            </Button>
          </div>
          {data.updatedByName && data.updatedAt !== null && <p className={page.small}>{`Last saved by ${data.updatedByName}, ${stamp(data.updatedAt)}.`}</p>}
        </div>

        <aside className={styles.previewBox} aria-label="What parents will see">
          <h2 className={styles.sectionHead}>What parents will see</h2>
          <ul className={styles.previewList}>
            {preview.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {hasProblem && <p className={page.small}>Fix the marked fields to see the new preview.</p>}
        </aside>
      </div>
      {guard.modal}
    </form>
  );
}
