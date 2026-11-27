import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MyAttendanceDto } from '@/api/dto/staffAttendance';
import { useRaiseRegularisationMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Drawer, TextArea, TextField, useToast } from '@/components/ui';
import { REG_REASON_MAX, REG_REASON_MIN, monthOf, regProblem } from '@/domain/staffAttendance';
import { dateLabel } from '@/domain/attendance';
import { regularisationSchema } from '@/lib/validationStaffAtt';
import { addDays } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors } from '../../students/forms';
import styles from '../missedPunch.module.css';

interface Props {
  schoolId: string;
  /** The month on screen: the day list, the lock, the count used and the window come from it. */
  my: MyAttendanceDto;
  /** The date chosen on the calendar. Null: the person picks a date inside the window. */
  date: string | null;
  onClose: () => void;
}

type Errors = Record<string, string>;
const FIELDS = ['date', 'inTime', 'outTime', 'reason'];
const GOES_TO = 'Goes to HR, or your reporting head.';

/** Flow 13d, screen D2: ask for a missing In or Out time for a day inside the window. */
export function MissedPunchDrawer({ schoolId, my, date: fixedDate, onClose }: Props) {
  const toast = useToast();
  const [raise, { isLoading: saving }] = useRaiseRegularisationMutation();
  const today = my.today?.date ?? '';
  const { windowDays, limit } = my.regs;
  const earliest = today ? addDays(today, -windowDays) : undefined;

  const [date, setDate] = useState(fixedDate ?? (today ? addDays(today, -1) : ''));
  const [inTime, setInTime] = useState('');
  const [outTime, setOutTime] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<{ text: string; retry: boolean } | null>(null);

  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  // What the screen knows about the chosen date: only days of the month on screen carry a lock, a count and a working-day flag.
  const inMonth = /^\d{4}-\d{2}-\d{2}$/.test(date) && monthOf(date) === my.month;
  const used = inMonth ? my.regs.used : 0;
  const working = inMonth ? (my.days.find((d) => d.date === date)?.kind ?? 'working') === 'working' : true;
  const locked = inMonth ? my.locked : false;

  const limitProblem = regProblem({ date: today, today, windowDays, usedThisMonth: used, limit, locked: false, inTime: '09:00', outTime: null, working: true });
  const limitReached = limitProblem?.code === 'REG_LIMIT' ? limitProblem.message : null;

  const usedText = inMonth ? `You have used ${used} of ${limit} missed punches for ${my.monthText}.` : `The limit is ${limit} missed punches a month.`;

  const validate = (): Errors => {
    const e: Errors = {};
    const parsed = regularisationSchema.safeParse({ date, inTime, outTime, reason });
    if (!parsed.success) Object.assign(e, zodErrors(parsed.error.issues));
    if (today && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const p = regProblem({ date, today, windowDays, usedThisMonth: used, limit, locked, inTime: inTime || null, outTime: outTime || null, working });
      if (p) {
        const key = p.field ?? 'form';
        e[key] ??= p.message;
      }
    }
    return e;
  };

  const send = async () => {
    setFormError(null);
    const e = validate();
    const { form, ...fields } = e;
    setErrors(fields);
    if (form) setFormError({ text: form, retry: false });
    if (Object.keys(e).length > 0) {
      focusFirstError();
      return;
    }
    try {
      const res = await raise({
        schoolId,
        body: { date, ...(inTime ? { inTime } : {}), ...(outTime ? { outTime } : {}), reason: reason.trim() },
      }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const named = serverFields(err);
      const conflict = isApiError(err) && err.status === 409;
      if (named) {
        const next: Errors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(named)) {
          if (FIELDS.includes(k)) next[k] ??= v;
          else rest.push(v);
        }
        setErrors(next);
        if (rest.length > 0) setFormError({ text: rest.join(' '), retry: false });
        focusFirstError();
      }
      if (!named || conflict) setFormError({ text: errorMessage(err), retry: !isApiError(err) || err.status >= 500 });
    }
  };

  const reasonLength = reason.trim().length;

  return (
    <Drawer
      open
      onClose={onClose}
      locked={saving}
      title="Missed punch"
      subtitle={fixedDate ? `For ${dateLabel(fixedDate)}.` : 'Ask for a missing In or Out time. HR or your reporting head decides it.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} disabled={!!limitReached} onClick={() => void send()}>
            Send request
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
        {limitReached && <Alert tone="warning">{limitReached}</Alert>}
        {formError && (
          <Alert
            tone="danger"
            action={
              formError.retry ? (
                <Button size="sm" variant="secondary" disabled={saving} onClick={() => void send()}>
                  Try again
                </Button>
              ) : undefined
            }
          >
            {formError.text}
          </Alert>
        )}

        <TextField
          label="Date"
          required
          type="date"
          value={date}
          min={earliest}
          max={today || undefined}
          onChange={(e) => {
            setDate(e.target.value);
            clear('date');
          }}
          error={errors.date}
          helper={errors.date ? undefined : fixedDate ? 'The date comes from the day you chose.' : `Pick a day from the last ${windowDays} days.`}
          disabled={saving || !!fixedDate}
        />

        <div className={styles.twoCols}>
          <TextField
            label="In time"
            type="time"
            value={inTime}
            onChange={(e) => {
              setInTime(e.target.value);
              clear('inTime', 'outTime');
            }}
            error={errors.inTime}
            helper={errors.inTime ? undefined : 'Give the In time, the Out time, or both.'}
            disabled={saving}
          />
          <TextField
            label="Out time"
            type="time"
            value={outTime}
            onChange={(e) => {
              setOutTime(e.target.value);
              clear('inTime', 'outTime');
            }}
            error={errors.outTime}
            disabled={saving}
          />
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
          helper={`${REG_REASON_MIN} to ${REG_REASON_MAX} characters (${reasonLength} written)`}
          disabled={saving}
        />

        <div className={styles.info}>
          <p className={styles.line}>{usedText}</p>
          <p className={styles.line}>{GOES_TO}</p>
        </div>
      </form>
    </Drawer>
  );
}
