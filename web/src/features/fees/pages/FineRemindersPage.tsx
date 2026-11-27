import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { FineRuleDto, FineRuleInput, ReminderScheduleDto } from '@/api/dto/dues';
import {
  useGetFineRuleQuery,
  useGetReminderScheduleQuery,
  useRunRemindersMutation,
  useSaveFineRuleMutation,
  useSaveReminderScheduleMutation,
} from '@/api/endpoints/dues';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Modal, PageHeader, Select, Switch, TextField, useToast } from '@/components/ui';
import { CHANNEL_ERROR, FINE_TYPES, FINE_UNIT, fineAmount, fineRuleErrors, type FineRule, type FineType } from '@/domain/dues';
import { MAX_PAISE, MAX_RUPEES, rupeeText, toPaise } from '@/domain/fees';
import { formatDate, formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { istDay } from '../parts/today';
import fr from '../fineReminders.module.css';
import styles from '../fees.module.css';

const CAP_FORMAT = 'Enter whole rupees, or leave it empty for no limit.';
const CAP_BIG = `The highest fine can be up to ${rupeeText(MAX_PAISE)}.`;
const NOT_RUN_YET = 'Not run yet';

/** Flow 12b, screen 13: whether and how the school charges a late fine, and which reminders go to parents and when. */
export function FineRemindersPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Fine and reminders');
  const rule = useGetFineRuleQuery({ schoolId });
  const schedule = useGetReminderScheduleQuery({ schoolId });
  return (
    <div className={styles.page}>
      <PageHeader title="Fine and reminders" subtitle="Decide whether the school charges a late fine, and which reminders go to parents and when." />
      <div className={fr.grid}>
        <Card title="Late fine">
          <QueryState loading={rule.isLoading} error={rule.error} retry={() => void rule.refetch()} lines={8}>
            {rule.data && <FineCard key={`${rule.data.updatedAt ?? 0}-${rule.data.enabled}`} schoolId={schoolId} data={rule.data} />}
          </QueryState>
        </Card>
        <Card title="Reminders">
          <QueryState loading={schedule.isLoading} error={schedule.error} retry={() => void schedule.refetch()} lines={8}>
            {schedule.data && <ReminderCard key={JSON.stringify([schedule.data.steps, schedule.data.channels])} schoolId={schoolId} data={schedule.data} />}
          </QueryState>
        </Card>
      </div>
    </div>
  );
}

/* ---------- late fine ---------- */

interface FineDraft {
  enabled: boolean;
  type: FineType;
  amount: string;
  graceDays: string;
  cap: string;
  startsOn: string;
}

const toDraft = (r: FineRuleDto): FineDraft => ({
  enabled: r.enabled,
  type: r.type,
  amount: String(r.amount / 100),
  graceDays: String(r.graceDays),
  cap: r.cap === null ? '' : String(r.cap / 100),
  startsOn: r.startsOn,
});

/** Whole number from typed text (commas and spaces allowed), or NaN. */
function whole(text: string): number {
  const clean = text.replace(/[,\s]/g, '');
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN;
}

interface Read {
  rule: Pick<FineRule, 'type' | 'amount' | 'graceDays' | 'cap' | 'startsOn'>;
  errors: FormErrors;
}

/** The typed values as the rule the server expects (rupees to paise), with the same checks the server runs. */
function readDraft(d: FineDraft): Read {
  const amount = toPaise(whole(d.amount));
  const graceDays = whole(d.graceDays);
  const capText = d.cap.trim();
  const cap = capText === '' ? null : toPaise(whole(capText));
  const errors: FormErrors = { ...fineRuleErrors({ amount, graceDays, cap, startsOn: d.startsOn }) };
  if (capText !== '') {
    if (Number.isNaN(cap)) errors.cap = CAP_FORMAT;
    else if (cap !== null && cap > MAX_PAISE) errors.cap = CAP_BIG;
  }
  if (Number.isNaN(amount) && !errors.amount) errors.amount = 'Enter an amount from 1 to 10,000.';
  return { rule: { type: d.type, amount, graceDays, cap, startsOn: d.startsOn }, errors };
}

/** "An instalment due 10 Oct pays Rs 100 on 31 Oct and Rs 200 on 30 Nov.", from the same function the server uses. */
function exampleLine(r: Read['rule']): string {
  const rule: FineRule = { enabled: true, ...r };
  const year = /^\d{4}/.test(r.startsOn) ? Number(r.startsOn.slice(0, 4)) : Number(istDay().slice(0, 4));
  const due = `${year}-10-10` < r.startsOn ? `${year + 1}-10-10` : `${year}-10-10`;
  const y = due.slice(0, 4);
  return `An instalment due 10 Oct pays ${rupeeText(fineAmount(rule, due, `${y}-10-31`))} on 31 Oct and ${rupeeText(fineAmount(rule, due, `${y}-11-30`))} on 30 Nov.`;
}

function FineCard({ schoolId, data }: { schoolId: string; data: FineRuleDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveFineRuleMutation();
  const [draft, setDraft] = useState<FineDraft>(() => toDraft(data));
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);

  const base = toDraft(data);
  const dirty = (Object.keys(base) as (keyof FineDraft)[]).some((k) => base[k] !== draft[k]);
  const read = readDraft(draft);
  const errors: FormErrors = { ...server, ...(tried ? read.errors : {}) };
  const locked = !data.can.edit || saving;

  const set = <K extends keyof FineDraft>(key: K, value: FineDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setServer((s) => {
      const { [key]: _gone, ...rest } = s;
      return rest;
    });
  };

  const send = async () => {
    setConfirmOff(false);
    setFormError(null);
    const body: FineRuleInput = { enabled: draft.enabled, ...read.rule };
    try {
      await save({ schoolId, body }).unwrap();
      toast('Late fine settings saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setServer(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const submit = () => {
    setTried(true);
    setServer({});
    if (Object.keys(read.errors).length > 0) return focusFirstError();
    if (data.enabled && !draft.enabled) return setConfirmOff(true);
    void send();
  };

  const discard = () => {
    setDraft(base);
    setServer({});
    setTried(false);
    setFormError(null);
  };

  return (
    <form
      noValidate
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {data.reason && <Alert tone="info">{data.reason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Switch
        label="Charge a late fine"
        checked={draft.enabled}
        onChange={(e) => set('enabled', e.target.checked)}
        disabled={!data.can.toggle || saving}
        helper={!data.can.toggle ? (data.toggleReason ?? undefined) : draft.enabled ? 'Late fines are on for this school.' : 'Late fines are off. Nothing is charged.'}
      />
      <div className={fr.fields}>
        <Select label="Fine type" required value={draft.type} onChange={(e) => set('type', e.target.value as FineType)} options={FINE_TYPES.map((t) => ({ value: t, label: t }))} disabled={locked} error={errors.type} />
        <TextField
          label={`Amount (${FINE_UNIT[draft.type]})`}
          required
          inputMode="numeric"
          autoComplete="off"
          prefixNode="₹"
          value={draft.amount}
          onChange={(e) => set('amount', e.target.value.replace(/[^\d,\s]/g, ''))}
          error={errors.amount}
          helper="Whole rupees, 1 to 10,000."
          disabled={locked}
        />
        <TextField
          label="Grace days"
          required
          inputMode="numeric"
          autoComplete="off"
          value={draft.graceDays}
          onChange={(e) => set('graceDays', e.target.value.replace(/[^\d]/g, ''))}
          error={errors.graceDays}
          helper="Fines start the day after the due date plus these days. 0 to 60."
          disabled={locked}
        />
        <TextField
          label="Highest fine per instalment"
          inputMode="numeric"
          autoComplete="off"
          prefixNode="₹"
          value={draft.cap}
          onChange={(e) => set('cap', e.target.value.replace(/[^\d,\s]/g, ''))}
          error={errors.cap}
          helper={`Whole rupees, up to ${rupeeText(toPaise(MAX_RUPEES))}. Leave empty for no limit.`}
          disabled={locked}
        />
        <TextField
          label="Fines start from"
          type="date"
          required
          value={draft.startsOn}
          onChange={(e) => set('startsOn', e.target.value)}
          error={errors.startsOn}
          helper="Items due before this date never get a fine."
          disabled={locked}
        />
      </div>
      <p className={fr.note}>Fines are charged on compulsory fees only (not on optional services, one-time fees or other charges). A fine is never charged on a fine.</p>
      <p className={fr.example} aria-live="polite">
        {Object.keys(read.errors).length === 0 ? exampleLine(read.rule) : 'Fix the fields above to see an example.'}
      </p>
      <div className={fr.buttons}>
        <Button type="submit" loading={saving} disabled={!data.can.edit || !dirty}>
          Save
        </Button>
        <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
          Discard changes
        </Button>
      </div>
      <p className={styles.small}>Changing the rule never changes fines already charged. It applies from the next calculation.</p>
      <p className={styles.small}>
        {`Fines charged this year: ${data.charged.count} (${rupeeText(data.charged.amount)}).${data.updatedBy && data.updatedAt ? ` Last changed by ${data.updatedBy} on ${formatDate(data.updatedAt)}.` : ''}`}
      </p>
      <Modal
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        title="Turn off late fines?"
        description="Fines already charged stay. No new fines are charged."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOff(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void send()}>
              Turn off and save
            </Button>
          </>
        }
      />
    </form>
  );
}

/* ---------- reminders ---------- */

interface ScheduleDraft {
  steps: { days: number; label: string; enabled: boolean }[];
  channels: ReminderScheduleDto['channels'];
}

function ReminderCard({ schoolId, data }: { schoolId: string; data: ReminderScheduleDto }) {
  const toast = useToast();
  const base = `/schools/${schoolId}/fees`;
  const [save, { isLoading: saving }] = useSaveReminderScheduleMutation();
  const [run, { isLoading: running }] = useRunRemindersMutation();
  const [draft, setDraft] = useState<ScheduleDraft>(() => ({ steps: data.steps, channels: data.channels }));
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<{ sent: number; skipped: number } | null>(null);

  const dirty = JSON.stringify({ s: data.steps, c: data.channels }) !== JSON.stringify({ s: draft.steps, c: draft.channels });
  const channelsBad = draft.steps.some((s) => s.enabled) && !draft.channels.some((c) => c.enabled);
  const channelError = server.channels ?? (tried && channelsBad ? CHANNEL_ERROR : undefined);
  const locked = !data.can.edit || saving;

  const setStep = (days: number, enabled: boolean) => setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.days === days ? { ...s, enabled } : s)) }));
  const setChannel = (channel: string, enabled: boolean) => {
    setServer({});
    setDraft((d) => ({ ...d, channels: d.channels.map((c) => (c.channel === channel ? { ...c, enabled } : c)) }));
  };

  const submit = async () => {
    setTried(true);
    setServer({});
    setFormError(null);
    if (channelsBad) {
      focusFirstError();
      return;
    }
    try {
      await save({ schoolId, body: { steps: draft.steps.map((s) => ({ days: s.days, enabled: s.enabled })), channels: draft.channels } }).unwrap();
      toast('Reminder settings saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) setServer(fields);
      else setFormError(errorMessage(e));
    }
  };

  const discard = () => {
    setDraft({ steps: data.steps, channels: data.channels });
    setServer({});
    setTried(false);
    setFormError(null);
  };

  const sendNow = async () => {
    setFormError(null);
    try {
      const r = await run({ schoolId }).unwrap();
      setResult({ sent: r.sent, skipped: r.skipped });
      toast(`Reminders sent to ${r.sent} parents. ${r.skipped} skipped.`);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const runBlocked = !data.can.run ? (data.reason ?? 'Only the Cashier and the Accountant can send reminders.') : null;

  return (
    <form
      noValidate
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {data.reason && <Alert tone="info">{data.reason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      <fieldset className={fr.group}>
        <legend className={fr.legend}>Send a reminder</legend>
        <ul className={fr.list}>
          {draft.steps.map((s) => (
            <li key={s.days} className={fr.row}>
              <Switch label={s.label} checked={s.enabled} onChange={(e) => setStep(s.days, e.target.checked)} disabled={locked} />
            </li>
          ))}
        </ul>
      </fieldset>
      <fieldset className={fr.group} aria-describedby="channel-note">
        <legend className={fr.legend}>Channels, in this order</legend>
        <ol className={fr.list}>
          {draft.channels.map((c, i) => (
            <li key={c.channel} className={fr.row}>
              <Switch label={`${i + 1}. ${c.channel}`} checked={c.enabled} onChange={(e) => setChannel(c.channel, e.target.checked)} disabled={locked} />
            </li>
          ))}
        </ol>
        {channelError && (
          <p role="alert" className={fr.error}>
            {channelError}
          </p>
        )}
        <p id="channel-note" className={fr.note}>
          A reminder goes by the first channel that works for the parent. The App needs the parent to be signed in to the Parent app; until then WhatsApp is used. Messages are written to the outbox in this release.
        </p>
      </fieldset>
      <div className={fr.buttons}>
        <Button type="submit" loading={saving} disabled={!data.can.edit || !dirty}>
          Save
        </Button>
        <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
          Discard changes
        </Button>
      </div>
      <div className={fr.runBox}>
        <div className={fr.buttons}>
          <Button variant="secondary" loading={running} disabled={!data.can.run} title={runBlocked ?? undefined} onClick={() => void sendNow()}>
            Send due reminders now
          </Button>
        </div>
        {runBlocked && <span className={styles.small}>{runBlocked}</span>}
        {dirty && !runBlocked && <span className={styles.small}>Reminders go out by the saved settings. Save your changes first.</span>}
        <span className={styles.small}>{data.lastRun ? `Last run ${formatDateTime(data.lastRun.at)} by ${data.lastRun.by}` : NOT_RUN_YET}</span>
        {result && (
          <Alert tone="success">
            {`Reminders sent to ${result.sent} parents. ${result.skipped} skipped. `}
            <Link to={`${base}/reminders`}>Open the reminders log</Link>
          </Alert>
        )}
      </div>
    </form>
  );
}
