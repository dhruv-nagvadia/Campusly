import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { AdjustResultDto } from '@/api/dto/leave';
import { useAdjustLeaveBalanceMutation, useGetLeaveBalancesQuery } from '@/api/endpoints/leave';
import { Alert, Button, Drawer, Form, Radio, RadioGroup, Select, Skeleton, TextArea, TextField } from '@/components/ui';
import { ADJUST_MAX, ADJUST_MIN, ADJUST_REASON_MAX, ADJUST_REASON_MIN, isHalfStep, OPENING_MAX } from '@/domain/leave';
import { ADJUST_RANGE_TEXT, adjustSchema } from '@/lib/validationLeave';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../balances.module.css';
import shared from '../leave.module.css';

interface Props {
  schoolId: string;
  staffId: string;
  onClose: () => void;
}

type Kind = 'Opening' | 'Adjustment';
const FORM_ID = 'adjust-balance-form';

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** Screen 9: adjust one person's balance of one leave type. Nothing changes at once: the Principal approves one request. */
export function AdjustBalanceDrawer({ schoolId, staffId, onClose }: Props) {
  const { data, isLoading, error, refetch } = useGetLeaveBalancesQuery({ schoolId, q: staffId });
  const [adjust, { isLoading: sending }] = useAdjustLeaveBalanceMutation();
  const [typeCode, setTypeCode] = useState('');
  const [kind, setKind] = useState<Kind>('Adjustment');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [done, setDone] = useState<AdjustResultDto | null>(null);

  const row = data?.rows.find((r) => r.staffId === staffId);
  const cell = row?.cells.find((c) => c.typeCode === typeCode);
  const manage = data?.can.manage ?? false;
  const n = days.trim() === '' ? Number.NaN : Number(days);
  const range = kind === 'Opening' ? n >= 0 && n <= OPENING_MAX : n >= ADJUST_MIN && n <= ADJUST_MAX && n !== 0;
  const valid = Number.isFinite(n) && isHalfStep(n) && range;
  const after = cell && valid ? cell.left + n : null;

  const submit = async () => {
    setFormError(null);
    setWaiting(null);
    const body = { staffId, typeCode, kind, days: n, reason: reason.trim() };
    const parsed = adjustSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!next.days && !range) next.days = ADJUST_RANGE_TEXT(kind);
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      setDone(await adjust({ schoolId, body }).unwrap());
    } catch (e) {
      const showTop = () => setTimeout(() => document.querySelector('[role="dialog"] [role="alert"], [role="dialog"] [role="status"]')?.scrollIntoView({ block: 'nearest' }), 0);
      if (errorCode(e) === 'ADJUSTMENT_WAITING') {
        setWaiting(errorMessage(e));
        return showTop();
      }
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        const known = ['typeCode', 'kind', 'days', 'reason'];
        if (!Object.keys(fields).some((k) => known.includes(k))) {
          setFormError(errorMessage(e));
          showTop();
        } else focusFirstError();
      } else {
        setFormError(errorMessage(e));
        showTop();
      }
    }
  };

  const changeKind = (k: Kind) => {
    setKind(k);
    setErrors((p) => ({ ...p, days: '', kind: '' }));
  };

  const footer = done ? (
    <div className={styles.footerButtons}>
      <Button onClick={onClose}>Close</Button>
    </div>
  ) : (
    <div className={styles.footerButtons}>
      <Button variant="secondary" onClick={onClose} disabled={sending}>
        Cancel
      </Button>
      <Button type="submit" form={FORM_ID} loading={sending} disabled={!row || !manage}>
        Send for approval
      </Button>
    </div>
  );

  return (
    <Drawer open onClose={onClose} locked={sending} title="Adjust balance" subtitle={row ? `${row.name} · ${row.staffId}` : undefined} footer={footer}>
      {isLoading ? (
        <Skeleton lines={7} />
      ) : error || !data ? (
        <Alert tone="danger" title="We could not load this" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
          {errorMessage(error)}
        </Alert>
      ) : !row ? (
        <Alert tone="warning">This staff member is not in the list any more. Close this panel and check the list.</Alert>
      ) : !manage ? (
        <Alert tone="info">{data.readOnlyReason ?? 'Only the HR Executive can adjust balances.'}</Alert>
      ) : done ? (
        <div className={shared.stack}>
          <Alert tone="success" title={`Sent for approval: ${done.requestNo}`}>
            {`Request ${done.requestNo} waits for the Principal. The balance of ${row.name} changes only after it is approved.`}
          </Alert>
        </div>
      ) : (
        <Form id={FORM_ID} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {waiting && (
            <Alert tone="warning" title={waiting}>
              Wait until the Principal decides it, then adjust again.
            </Alert>
          )}
          <TextField label="Staff" value={`${row.name} (${row.staffId}), ${row.designation}`} readOnly disabled helper="Fixed: you chose this person in the list." />
          <Select
            label="Leave type"
            required
            value={typeCode}
            onChange={(e) => {
              setTypeCode(e.target.value);
              setErrors((p) => ({ ...p, typeCode: '' }));
            }}
            placeholder="Choose a leave type"
            options={data.types.map((t) => ({ value: t.code, label: `${t.name} (${t.code})` }))}
            error={errors.typeCode}
          />
          <RadioGroup legend="Kind" error={errors.kind} inline>
            <Radio name="kind" label="Adjustment" checked={kind === 'Adjustment'} onChange={() => changeKind('Adjustment')} helper="Add or take away days." />
            <Radio name="kind" label="Opening" checked={kind === 'Opening'} onChange={() => changeKind('Opening')} helper="The starting balance. Once for each person and type in a year." />
          </RadioGroup>
          <TextField
            label="Days"
            required
            type="number"
            inputMode="decimal"
            step={0.5}
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
              setErrors((p) => ({ ...p, days: '' }));
            }}
            error={errors.days}
            helper={kind === 'Opening' ? `${ADJUST_RANGE_TEXT('Opening')} Steps of 0.5.` : `${ADJUST_RANGE_TEXT('Adjustment')} Steps of 0.5. Use a minus sign to take days away.`}
          />
          {cell && (
            <div className={styles.preview} aria-live="polite">
              <p className={styles.previewMain}>{after === null ? `${cell.typeCode}: ${cell.left} now` : `${cell.typeCode}: ${cell.left} now, ${after} after approval`}</p>
              {after !== null && after < 0 && <p className={`${styles.previewNote} ${styles.bad}`}>This makes the balance negative.</p>}
              {cell.pending > 0 && <p className={styles.previewNote}>{`"Now" is what is left after the ${cell.pending} ${cell.pending === 1 ? 'day' : 'days'} waiting in leave requests.`}</p>}
              {after !== null && <p className={styles.previewNote}>{`Change: ${signed(n)} ${n === 1 || n === -1 ? 'day' : 'days'}. The balance does not change until the Principal approves.`}</p>}
            </div>
          )}
          <TextArea
            label="Reason"
            required
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((p) => ({ ...p, reason: '' }));
            }}
            error={errors.reason}
            helper={`${ADJUST_REASON_MIN} to ${ADJUST_REASON_MAX} characters · ${reason.trim().length}/${ADJUST_REASON_MAX}`}
          />
          <Alert tone="info">The Principal approves every balance change. You cannot approve it yourself.</Alert>
        </Form>
      )}
    </Drawer>
  );
}
