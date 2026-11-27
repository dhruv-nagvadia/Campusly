import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useAddManualPunchMutation, useGetShiftsQuery } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Drawer, Radio, RadioGroup, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { MANUAL_REASON_MAX, MANUAL_REASON_MIN } from '@/domain/staffAttendance';
import { manualPunchSchema } from '@/lib/validationStaffAtt';
import { istDay } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors } from '../../students/forms';
import styles from '../actions.module.css';

export interface PunchPerson {
  id: string;
  name: string;
  code: string;
}

interface Props {
  schoolId: string;
  /** The person of the row this was opened from (fixed), or null to pick one. */
  person: PunchPerson | null;
  /** The date shown on the Today page. */
  date: string;
  /** The first day attendance is kept. */
  startsOn: string;
  onClose: () => void;
}

type Errors = Record<string, string>;
type Direction = 'in' | 'out';

const FIELDS = ['staffId', 'date', 'time', 'direction', 'reason'];
/** Answers about the date: shown on the Date field. */
const DATE_CODES = ['FUTURE_DATE', 'BEFORE_START', 'NOT_EXPECTED', 'MONTH_LOCKED'];

/** Flow 13d, screen D5a: HR adds a punch the device or phone did not record. Both the new and the old punches stay. */
export function ManualPunchDrawer({ schoolId, person, date: initialDate, startsOn, onClose }: Props) {
  const toast = useToast();
  const today = istDay();
  const [add, { isLoading: saving }] = useAddManualPunchMutation();
  const options = useGetShiftsQuery({ schoolId }, { skip: person !== null });

  const [staffId, setStaffId] = useState(person?.id ?? '');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [direction, setDirection] = useState<Direction | ''>('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const send = async () => {
    setFormError(null);
    const parsed = manualPunchSchema.safeParse({ staffId, date, time, direction: direction === '' ? undefined : direction, reason });
    const e: Errors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!e.date && date > today) e.date = 'Pick today or an earlier day.';
    if (!e.date && date < startsOn) e.date = 'Attendance is not kept for this date.';
    if (e.direction) e.direction = 'Choose In or Out';
    setErrors(e);
    if (Object.keys(e).length > 0 || direction === '') {
      focusFirstError();
      return;
    }
    try {
      const res = await add({ schoolId, body: { staffId, date, time, direction, reason: reason.trim() } }).unwrap();
      toast(res.message);
      onClose();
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
      } else if (code && DATE_CODES.includes(code)) {
        setErrors({ date: errorMessage(err) });
        focusFirstError();
      } else {
        setFormError(errorMessage(err));
      }
    }
  };

  const people = options.data?.staffOptions ?? [];

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      locked={saving}
      title="Add punch"
      subtitle="Add a punch the device or the phone did not record. The old punches stay on record."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void send()}>
            Add punch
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
              <Button size="sm" variant="secondary" disabled={saving} onClick={() => void send()}>
                Try again
              </Button>
            }
          >
            {formError}
          </Alert>
        )}

        {person ? (
          <TextField label="Person" value={`${person.name} (${person.code})`} disabled readOnly helper="Fixed because you opened this from a row." />
        ) : options.isLoading ? (
          <Skeleton lines={2} />
        ) : options.error ? (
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
            required
            placeholder="Choose a person"
            value={staffId}
            options={people.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
            onChange={(e) => {
              setStaffId(e.target.value);
              clear('staffId');
            }}
            error={errors.staffId}
            disabled={saving}
          />
        )}

        <div className={styles.twoCols}>
          <TextField
            label="Date"
            required
            type="date"
            value={date}
            min={startsOn}
            max={today}
            onChange={(e) => {
              setDate(e.target.value);
              clear('date');
            }}
            error={errors.date}
            helper={errors.date ? undefined : 'Today or an earlier day.'}
            disabled={saving}
          />
          <TextField
            label="Time"
            required
            type="time"
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              clear('time');
            }}
            error={errors.time}
            helper={errors.time ? undefined : '24-hour, for example 09:30.'}
            disabled={saving}
          />
        </div>

        <RadioGroup legend="Punch" error={errors.direction} inline>
          {(['in', 'out'] as const).map((d) => (
            <Radio
              key={d}
              name="direction"
              value={d}
              label={d === 'in' ? 'In' : 'Out'}
              checked={direction === d}
              disabled={saving}
              onChange={() => {
                setDirection(d);
                clear('direction');
              }}
            />
          ))}
        </RadioGroup>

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
          helper={`${MANUAL_REASON_MIN} to ${MANUAL_REASON_MAX} characters (${reason.trim().length} written)`}
          disabled={saving}
        />
      </form>
    </Drawer>
  );
}
