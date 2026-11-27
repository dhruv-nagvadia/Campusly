import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { OnDutyDto, OnDutyListDto } from '@/api/dto/substitutions';
import { useAddOnDutyEntryMutation, useGetOnDutyEntriesQuery, useRemoveOnDutyEntryMutation } from '@/api/endpoints/substitutions';
import { Alert, Badge, Button, Checkbox, Drawer, Radio, RadioGroup, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { ON_DUTY_KINDS, ON_DUTY_REASON_MAX, ON_DUTY_REASON_MIN, type OnDutyKind } from '@/domain/substitution';
import { onDutySchema } from '@/lib/validationSubstitution';
import { istDay } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors } from '../../students/forms';
import styles from '../onDuty.module.css';

export interface OnDutyDrawerProps {
  schoolId: string;
  open: boolean;
  onClose: () => void;
  /** The date shown on the board, used as the default From date. */
  defaultDate: string;
  /** False for roles that may only read (the list is shown without Add or Remove). */
  canChange: boolean;
}

type Errors = Record<string, string>;

const FIELDS = ['staffId', 'from', 'to', 'periods', 'kind', 'reason'];
/** Answers about the person: shown on the Teacher field. */
const PERSON_CODES = ['ALREADY_ON_LEAVE', 'OVERLAP'];
const READ_ONLY_DEFAULT = 'Only the people who run the substitution chart can add or remove On duty entries.';

/** Flow 13e, screen E6: the On duty entries of the school (current and coming), with Remove, and a form to add one. */
export function OnDutyDrawer(props: OnDutyDrawerProps) {
  if (!props.open) return null;
  return <OnDutyPanel {...props} />;
}

function OnDutyPanel({ schoolId, onClose, defaultDate, canChange }: OnDutyDrawerProps) {
  const toast = useToast();
  const list = useGetOnDutyEntriesQuery({ schoolId });
  const [add, { isLoading: adding }] = useAddOnDutyEntryMutation();
  const today = istDay();
  const startDate = defaultDate >= today ? defaultDate : today;

  const [staffId, setStaffId] = useState('');
  const [from, setFrom] = useState(startDate);
  const [to, setTo] = useState(startDate);
  const [allDay, setAllDay] = useState(true);
  const [slots, setSlots] = useState<string[]>([]);
  const [kind, setKind] = useState<OnDutyKind | ''>('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const data = list.data;
  const formOff = adding || !canChange;
  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const send = async () => {
    setFormError(null);
    const parsed = onDutySchema.safeParse({ staffId, from, to, periods: allDay ? 'day' : slots, kind: kind === '' ? undefined : kind, reason });
    const e: Errors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!allDay && slots.length === 0) e.periods = 'Pick at least one period';
    if (!e.from && from < today) e.from = 'Start from today or a later day';
    setErrors(e);
    if (Object.keys(e).length > 0 || !parsed.success || kind === '') {
      focusFirstError();
      return;
    }
    try {
      await add({ schoolId, body: { staffId, from, to, periods: allDay ? 'day' : slots, kind, reason: reason.trim() } }).unwrap();
      const who = data?.teachers.find((t) => t.id === staffId)?.name ?? 'the teacher';
      toast(`On duty entry added for ${who}.`);
      setStaffId('');
      setSlots([]);
      setReason('');
      setErrors({});
    } catch (err) {
      const fields = serverFields(err);
      const code = errorCode(err);
      if (fields) {
        const next: Errors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(fields)) {
          if (FIELDS.includes(k)) next[k] ??= v;
          else rest.push(v);
        }
        setErrors(next);
        if (rest.length > 0) setFormError(rest.join(' '));
        focusFirstError();
      } else if (code && PERSON_CODES.includes(code)) {
        setErrors({ staffId: errorMessage(err) });
        focusFirstError();
      } else {
        setFormError(errorMessage(err));
      }
    }
  };

  // An entry made by an exam duty (Flow 15a-3) has no Remove, but it is current until its last day.
  const todayIso = istDay();
  const isCurrent = (i: OnDutyDto) => i.canRemove || (!!i.fromExam && i.to >= todayIso);
  const current = data?.items.filter(isCurrent) ?? [];
  const ended = data?.items.filter((i) => !isCurrent(i)) ?? [];

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      locked={adding}
      title="On duty entries"
      subtitle="A teacher on duty is not in class. Their periods then need cover."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={adding}>
            Close
          </Button>
          {data && (
            <Button loading={adding} disabled={!canChange} onClick={() => void send()}>
              Add On duty entry
            </Button>
          )}
        </>
      }
    >
      <div className={styles.body}>
        {list.isLoading ? (
          <Skeleton lines={6} />
        ) : list.error || !data ? (
          <Alert
            tone="danger"
            title="We could not load this"
            action={
              <Button size="sm" variant="secondary" onClick={() => void list.refetch()}>
                Try again
              </Button>
            }
          >
            {errorMessage(list.error)}
          </Alert>
        ) : (
          <>
            {!canChange && <Alert tone="info">{data.can.readOnlyReason ?? READ_ONLY_DEFAULT}</Alert>}

            <section className={styles.section} aria-labelledby="duty-current">
              <h3 id="duty-current" className={styles.sectionTitle}>
                Current and coming entries
              </h3>
              {current.length === 0 ? (
                <p className={styles.muted}>No On duty entries right now.</p>
              ) : (
                <ul className={styles.list}>
                  {current.map((e) => (
                    <EntryCard key={e.id} schoolId={schoolId} entry={e} canChange={canChange} />
                  ))}
                </ul>
              )}
            </section>

            {ended.length > 0 && (
              <section className={styles.section} aria-labelledby="duty-ended">
                <h3 id="duty-ended" className={styles.sectionTitle}>
                  Ended in the last 30 days
                </h3>
                <ul className={styles.list}>
                  {ended.map((e) => (
                    <EntryCard key={e.id} schoolId={schoolId} entry={e} canChange={false} />
                  ))}
                </ul>
                <p className={styles.small}>Ended entries stay in the record.</p>
              </section>
            )}

            <section className={styles.section} aria-labelledby="duty-add">
              <h3 id="duty-add" className={styles.sectionTitle}>
                Add an entry
              </h3>
              <AddForm
                data={data}
                values={{ staffId, from, to, allDay, slots, kind, reason }}
                errors={errors}
                formError={formError}
                disabled={formOff}
                today={today}
                onRetry={() => void send()}
                onSubmit={() => void send()}
                set={{
                  staffId: (v) => {
                    setStaffId(v);
                    clear('staffId');
                  },
                  from: (v) => {
                    setFrom(v);
                    if (to < v) setTo(v);
                    clear('from', 'to');
                  },
                  to: (v) => {
                    setTo(v);
                    clear('to');
                  },
                  allDay: (v) => {
                    setAllDay(v);
                    clear('periods');
                  },
                  slots: (v) => {
                    setSlots(v);
                    clear('periods');
                  },
                  kind: (v) => {
                    setKind(v);
                    clear('kind');
                  },
                  reason: (v) => {
                    setReason(v);
                    clear('reason');
                  },
                }}
              />
            </section>
          </>
        )}
      </div>
    </Drawer>
  );
}

/* ---------- one entry ---------- */

function EntryCard({ schoolId, entry: e, canChange }: { schoolId: string; entry: OnDutyDto; canChange: boolean }) {
  const toast = useToast();
  const [remove, { isLoading: removing }] = useRemoveOnDutyEntryMutation();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doRemove = async () => {
    setError(null);
    try {
      const res = await remove({ schoolId, entryId: e.id }).unwrap();
      toast(res.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <li className={styles.entry} aria-label={`${e.staffName}, ${e.kind}, ${e.rangeText}, ${e.periodsText}`}>
      <div className={styles.entryTop}>
        <p className={styles.entryName}>{`${e.staffName} (${e.code})`}</p>
        <div className={styles.entryTags}>
          <Badge tone="info">{e.kind}</Badge>
          {e.fromExam && <Badge tone="accent">Set by exam duty</Badge>}
        </div>
      </div>
      <p className={styles.line}>{`${e.rangeText} · ${e.periodsText}`}</p>
      <p className={styles.line}>{e.reason}</p>
      <p className={styles.small}>{`Added by ${e.byName}`}</p>
      {error && (
        <Alert
          tone="danger"
          action={
            <Button size="sm" variant="secondary" disabled={removing} onClick={() => void doRemove()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      {e.fromExam && <p className={styles.small}>{`${SEATING_TEXTS.onDutyManaged} (${e.fromExam.examName})`}</p>}
      {canChange &&
        e.canRemove &&
        (confirm ? (
          <div className={styles.confirm} role="group" aria-label={`Remove On duty entry for ${e.staffName}`}>
            <p className={styles.line}>{`Remove this entry? ${e.staffName} is no longer on duty on these days. Proxies given because of it are removed and the substitutes are told.`}</p>
            <div className={styles.confirmButtons}>
              <Button variant="danger" size="sm" loading={removing} onClick={() => void doRemove()}>
                Yes, remove
                <span className="sr-only">{` On duty entry for ${e.staffName}, ${e.rangeText}`}</span>
              </Button>
              <Button variant="secondary" size="sm" disabled={removing} onClick={() => setConfirm(false)}>
                Keep
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <Button variant="secondary" size="sm" onClick={() => setConfirm(true)}>
              Remove
              <span className="sr-only">{` On duty entry for ${e.staffName}, ${e.rangeText}`}</span>
            </Button>
          </div>
        ))}
    </li>
  );
}

/* ---------- the add form ---------- */

interface Values {
  staffId: string;
  from: string;
  to: string;
  allDay: boolean;
  slots: string[];
  kind: OnDutyKind | '';
  reason: string;
}

interface Setters {
  staffId: (v: string) => void;
  from: (v: string) => void;
  to: (v: string) => void;
  allDay: (v: boolean) => void;
  slots: (v: string[]) => void;
  kind: (v: OnDutyKind) => void;
  reason: (v: string) => void;
}

interface FormProps {
  data: OnDutyListDto;
  values: Values;
  errors: Errors;
  formError: string | null;
  disabled: boolean;
  today: string;
  set: Setters;
  onSubmit: () => void;
  onRetry: () => void;
}

function AddForm({ data, values: v, errors, formError, disabled, today, set, onSubmit, onRetry }: FormProps) {
  const toggle = (slot: string) => set.slots(v.slots.includes(slot) ? v.slots.filter((s) => s !== slot) : [...v.slots, slot]);
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {formError && (
        <Alert
          tone="danger"
          action={
            <Button size="sm" variant="secondary" disabled={disabled} onClick={onRetry}>
              Try again
            </Button>
          }
        >
          {formError}
        </Alert>
      )}

      <Select
        label="Teacher"
        required
        placeholder="Choose a teacher"
        value={v.staffId}
        options={data.teachers.map((t) => ({ value: t.id, label: `${t.name} (${t.code})` }))}
        onChange={(e) => set.staffId(e.target.value)}
        error={errors.staffId}
        disabled={disabled}
      />

      <div className={styles.twoCols}>
        <TextField label="From" required type="date" value={v.from} min={today} onChange={(e) => set.from(e.target.value)} error={errors.from} disabled={disabled} />
        <TextField
          label="To"
          required
          type="date"
          value={v.to}
          min={v.from || today}
          onChange={(e) => set.to(e.target.value)}
          error={errors.to}
          helper={errors.to ? undefined : 'An entry can cover up to 60 days.'}
          disabled={disabled}
        />
      </div>

      <RadioGroup legend="Time" inline>
        <Radio name="on-duty-time" value="day" label="All day" checked={v.allDay} disabled={disabled} onChange={() => set.allDay(true)} />
        <Radio name="on-duty-time" value="periods" label="Chosen periods" checked={!v.allDay} disabled={disabled} onChange={() => set.allDay(false)} />
      </RadioGroup>

      {!v.allDay && (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Periods</legend>
          {data.slots.length === 0 ? (
            <p className={styles.muted}>The school has no periods set up yet.</p>
          ) : (
            <div className={styles.slots}>
              {data.slots.map((s) => (
                <Checkbox key={s} label={s} checked={v.slots.includes(s)} disabled={disabled} onChange={() => toggle(s)} />
              ))}
            </div>
          )}
          {errors.periods && (
            <p role="alert" className={styles.error}>
              {errors.periods}
            </p>
          )}
        </fieldset>
      )}

      <Select
        label="Kind"
        required
        placeholder="Choose a kind"
        value={v.kind}
        options={ON_DUTY_KINDS.map((k) => ({ value: k, label: k }))}
        onChange={(e) => set.kind(e.target.value as OnDutyKind)}
        error={errors.kind}
        disabled={disabled}
      />

      <TextArea
        label="Reason"
        required
        rows={3}
        value={v.reason}
        onChange={(e) => set.reason(e.target.value)}
        error={errors.reason}
        helper={`${ON_DUTY_REASON_MIN} to ${ON_DUTY_REASON_MAX} characters (${v.reason.trim().length} written)`}
        disabled={disabled}
      />
    </form>
  );
}
