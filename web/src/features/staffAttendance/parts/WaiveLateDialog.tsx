import { useEffect, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { LateWaiverCheckDto, LateWaiverResultDto } from '@/api/dto/staffAttendance';
import { useCheckLateWaiverMutation, useGetShiftsQuery, useRaiseLateWaiverMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Modal, Select, Skeleton, TextArea, TextField } from '@/components/ui';
import { monthFirst, monthOf, WAIVER_REASON_MAX, WAIVER_REASON_MIN } from '@/domain/staffAttendance';
import { waiverSchema } from '@/lib/validationStaffAtt';
import { istDay } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors } from '../../students/forms';
import styles from '../actions.module.css';

interface Props {
  schoolId: string;
  /** The date shown on the Today page: the range starts at the first of its month and ends on it. */
  date: string;
  onClose: () => void;
}

type Errors = Record<string, string>;
type Check = { sig: string; data?: LateWaiverCheckDto; error?: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FIELDS = ['staffId', 'from', 'to', 'reason'];
const ORDER_TEXT = 'The first date must not be after the last.';

const marksText = (n: number): string => `${n} late ${n === 1 ? 'mark' : 'marks'}`;
const resultLine = (c: LateWaiverCheckDto): string => `${marksText(c.count)} of ${c.people} ${c.people === 1 ? 'person' : 'people'} will be waived.`;

/** Flow 13d, screen D6: ask the Principal to cancel late marks of one person or everyone over a range of days. */
export function WaiveLateDialog({ schoolId, date, onClose }: Props) {
  const today = istDay();
  const options = useGetShiftsQuery({ schoolId });
  const [check] = useCheckLateWaiverMutation();
  const [raise, { isLoading: sending }] = useRaiseLateWaiverMutation();

  const [staffId, setStaffId] = useState('');
  const [from, setFrom] = useState(monthFirst(monthOf(date)));
  const [to, setTo] = useState(date);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Check | null>(null);
  const [done, setDone] = useState<LateWaiverResultDto | null>(null);

  const datesOk = DATE_RE.test(from) && DATE_RE.test(to) && from <= to;
  const orderBad = DATE_RE.test(from) && DATE_RE.test(to) && from > to;
  const sig = datesOk ? `${staffId}|${from}|${to}` : '';

  /* The dry run: after a short pause once the person or the dates change. */
  useEffect(() => {
    if (!sig) return;
    let live = true;
    const t = setTimeout(() => {
      check({ schoolId, body: { staffId: staffId === '' ? null : staffId, from, to } })
        .unwrap()
        .then((data) => live && setChecked({ sig, data }))
        .catch((e: unknown) => live && setChecked({ sig, error: errorMessage(e) }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const now = checked && checked.sig === sig ? checked : null;
  const nothing = !!now?.data && now.data.count === 0;
  const ready = !!now?.data && now.data.count > 0;

  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const send = async () => {
    setFormError(null);
    const parsed = waiverSchema.safeParse({ staffId: staffId === '' ? null : staffId, from, to, reason });
    const e: Errors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (orderBad) e.to = ORDER_TEXT;
    setErrors(e);
    if (Object.keys(e).length > 0) {
      focusFirstError();
      return;
    }
    try {
      setDone(await raise({ schoolId, body: { staffId: staffId === '' ? null : staffId, from, to, reason: reason.trim() } }).unwrap());
    } catch (err) {
      const fields = serverFields(err);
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
      } else {
        setFormError(errorMessage(err));
        // Marks changed since the dry run: ask again.
        if (errorCode(err) === 'NO_LATE_MARKS') setChecked(null);
      }
    }
  };

  const people = options.data?.staffOptions ?? [];
  const sample = now?.data?.sample ?? [];
  const more = now?.data ? Math.max(0, now.data.count - sample.length) : 0;

  if (done) {
    return (
      <Modal
        open
        onClose={onClose}
        size="md"
        title="Waive late marks"
        footer={<Button onClick={onClose}>Done</Button>}
      >
        <Alert tone="success" title={done.message}>
          It counts only after approval.
        </Alert>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={sending}
      title="Waive late marks"
      description="Ask the Principal to cancel late marks that should not count, for one person or for everyone."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button loading={sending} disabled={!ready} title={ready ? undefined : nothing ? 'There are no late marks to waive in these dates.' : 'Pick the dates to see the late marks first.'} onClick={() => void send()}>
            Send for approval
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {formError && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" disabled={sending} onClick={() => void send()}>
                Try again
              </Button>
            }
          >
            {formError}
          </Alert>
        )}

        {options.error ? (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" onClick={() => void options.refetch()}>
                Try again
              </Button>
            }
          >
            {errorMessage(options.error)}
          </Alert>
        ) : (
          <Select
            label="Person"
            value={staffId}
            options={[{ value: '', label: options.isLoading ? 'Loading…' : 'Everyone' }, ...people.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))]}
            onChange={(e) => {
              setStaffId(e.target.value);
              clear('staffId');
            }}
            error={errors.staffId}
            helper={errors.staffId ? undefined : 'Leave on Everyone to waive the late marks of all staff.'}
            disabled={sending || options.isLoading}
          />
        )}

        <div className={styles.twoCols}>
          <TextField
            label="From"
            required
            type="date"
            value={from}
            max={today}
            onChange={(e) => {
              setFrom(e.target.value);
              clear('from', 'to');
            }}
            error={errors.from}
            disabled={sending}
          />
          <TextField
            label="To"
            required
            type="date"
            value={to}
            max={today}
            onChange={(e) => {
              setTo(e.target.value);
              clear('from', 'to');
            }}
            error={errors.to ?? (orderBad ? ORDER_TEXT : undefined)}
            disabled={sending}
          />
        </div>

        <div aria-live="polite">
          {datesOk &&
            (!now ? (
              <Skeleton lines={2} />
            ) : now.error ? (
              <Alert tone="warning">{now.error}</Alert>
            ) : nothing ? (
              <Alert tone="warning">There are no late marks to waive in these dates.</Alert>
            ) : (
              now.data && (
                <div className={styles.result}>
                  <h3 className={styles.resultTitle}>{resultLine(now.data)}</h3>
                  <ul className={styles.sample} aria-label="Late marks that will be waived">
                    {sample.map((s, i) => (
                      <li key={`${s.staffName}-${s.dateText}-${i}`}>{`${s.staffName}, ${s.dateText}`}</li>
                    ))}
                  </ul>
                  {more > 0 && <p className={styles.small}>{`and ${more} more`}</p>}
                </div>
              )
            ))}
        </div>

        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            clear('reason');
          }}
          error={errors.reason}
          helper={`${WAIVER_REASON_MIN} to ${WAIVER_REASON_MAX} characters (${reason.trim().length} written)`}
          disabled={sending}
        />
      </form>
    </Modal>
  );
}
