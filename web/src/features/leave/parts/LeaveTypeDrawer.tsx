import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { LeaveTypeDto, LeaveTypeInput } from '@/api/dto/leave';
import { useAddLeaveTypeMutation, useChangeLeaveTypeMutation } from '@/api/endpoints/leave';
import { Alert, Button, Drawer, Form, Select, Switch, TextField, useToast } from '@/components/ui';
import {
  GENDER_RESTRICTIONS,
  LEAVE_KINDS,
  MAX_LEAVE_TYPES,
  TYPE_NAME_MAX,
  type GenderRestriction,
  type LeaveKind,
} from '@/domain/leave';
import { typeSchema } from '@/lib/validationLeave';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../policy.module.css';

const SYSTEM_REASON = 'This is a system leave type.';
const GENDER_LABEL: Record<GenderRestriction, string> = {
  any: 'No restriction',
  female: 'Women only',
  male: 'Men only',
};
const FORM_ID = 'leave-type-form';

interface Draft {
  code: string;
  name: string;
  kind: LeaveKind;
  paid: boolean;
  usesBalance: boolean;
  halfDay: boolean;
  maxAtOnce: string;
  noticeDays: string;
  backdateDays: string;
  documentAfter: string;
  sandwich: boolean;
  gender: GenderRestriction;
  statutory: boolean;
  active: boolean;
  sort: string;
}

const blank = (sort: number): Draft => ({
  code: '',
  name: '',
  kind: 'Other',
  paid: true,
  usesBalance: true,
  halfDay: true,
  maxAtOnce: '',
  noticeDays: '0',
  backdateDays: '0',
  documentAfter: '',
  sandwich: false,
  gender: 'any',
  statutory: false,
  active: true,
  sort: String(sort),
});

const fromType = (t: LeaveTypeDto): Draft => ({
  code: t.code,
  name: t.name,
  kind: t.kind,
  paid: t.paid,
  usesBalance: t.usesBalance,
  halfDay: t.halfDay,
  maxAtOnce: t.maxAtOnce === null ? '' : String(t.maxAtOnce),
  noticeDays: String(t.noticeDays),
  backdateDays: String(t.backdateDays),
  documentAfter: t.documentAfter === null ? '' : String(t.documentAfter),
  sandwich: t.sandwich,
  gender: t.gender,
  statutory: t.statutory,
  active: t.status === 'Active',
  sort: String(t.sort),
});

/** What a kind fixes (brief 3a): Without pay is unpaid with no balance, On duty has no balance, Maternity has no half day, is for women and statutory. */
function forced(kind: LeaveKind): {
  values: Partial<Draft>;
  reasons: Partial<Record<keyof Draft, string>>;
} {
  if (kind === 'Without pay')
    return {
      values: { paid: false, usesBalance: false },
      reasons: {
        paid: 'Leave without pay is always unpaid.',
        usesBalance: 'Leave without pay has no balance.',
      },
    };
  if (kind === 'On duty')
    return { values: { usesBalance: false }, reasons: { usesBalance: 'On duty has no balance.' } };
  if (kind === 'Maternity')
    return {
      values: { halfDay: false, gender: 'female', statutory: true },
      reasons: {
        halfDay: 'Maternity leave has no half day.',
        gender: 'Maternity leave is for women staff.',
        statutory: 'Maternity leave is statutory.',
      },
    };
  return { values: {}, reasons: {} };
}

const RANGE: Record<
  'maxAtOnce' | 'noticeDays' | 'backdateDays' | 'documentAfter' | 'sort',
  string
> = {
  maxAtOnce: 'Use 1 to 365 days.',
  noticeDays: 'Use 0 to 60 days.',
  backdateDays: 'Use 0 to 7 days.',
  documentAfter: 'Use 0 to 365 days.',
  sort: 'Use 1 to 20.',
};
const OPTIONAL = new Set(['maxAtOnce', 'documentAfter']);

/** Whole number from typed text, null for blank, NaN for anything else. */
const whole = (t: string): number | null =>
  t.trim() === '' ? null : /^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN;

interface Props {
  schoolId: string;
  /** The type being edited, or null to add one. */
  type: LeaveTypeDto | null;
  /** Types the school has now (the limit is 12). */
  count: number;
  /** Why the form cannot be changed (read only), or null. */
  readOnlyReason: string | null;
  onClose: () => void;
}

/** Flow 13a, screen 7: add or edit one leave type. */
export function LeaveTypeDrawer({ schoolId, type, count, readOnlyReason, onClose }: Props) {
  const toast = useToast();
  const [add, adding] = useAddLeaveTypeMutation();
  const [change, changing] = useChangeLeaveTypeMutation();
  const busy = adding.isLoading || changing.isLoading;
  const [d, setD] = useState<Draft>(() => (type ? fromType(type) : blank(Math.min(count + 1, 20))));
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const full = !type && count >= MAX_LEAVE_TYPES;
  const locked = !!readOnlyReason || busy;
  const system = !!type?.system;
  const fix = forced(d.kind);
  const shown: Draft = { ...d, ...fix.values };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setD((x) => ({ ...x, [key]: value }));
    setErrors((e) => {
      const { [key]: _gone, ...rest } = e;
      return rest;
    });
  };
  const pickKind = (kind: LeaveKind) => {
    setD((x) => ({ ...x, kind, ...forced(kind).values }));
    setErrors((e) => {
      const { kind: _gone, ...rest } = e;
      return rest;
    });
  };

  const submit = async () => {
    setFormError(null);
    if (full) {
      setFormError(`You can have at most ${MAX_LEAVE_TYPES} leave types.`);
      return;
    }
    const nums = {
      maxAtOnce: whole(shown.maxAtOnce),
      noticeDays: whole(shown.noticeDays),
      backdateDays: whole(shown.backdateDays),
      documentAfter: whole(shown.documentAfter),
      sort: whole(shown.sort),
    };
    const parsed = typeSchema.safeParse({
      code: shown.code,
      name: shown.name,
      kind: shown.kind,
      paid: shown.paid,
      usesBalance: shown.usesBalance,
      halfDay: shown.halfDay,
      ...nums,
      sandwich: shown.sandwich,
      gender: shown.gender,
      statutory: shown.statutory,
      status: shown.active ? 'Active' : 'Off',
    });
    const found: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    for (const [k, v] of Object.entries(nums)) {
      if (Number.isNaN(v) || (v === null && !OPTIONAL.has(k)))
        found[k] = RANGE[k as keyof typeof RANGE];
    }
    if (!parsed.success || Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstError();
      return;
    }
    setErrors({});
    const body: LeaveTypeInput = parsed.data;
    try {
      if (type) await change({ schoolId, id: type.id, body }).unwrap();
      else await add({ schoolId, body }).unwrap();
      toast(type ? 'Leave type saved' : 'Leave type added');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const sysReason = system ? SYSTEM_REASON : undefined;
  const inUse = !!type?.inUse;

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      size="lg"
      title={type ? 'Edit leave type' : 'Add leave type'}
      subtitle={
        type
          ? `${type.code}: ${type.name}`
          : 'Set how this kind of leave works. Days per year are set on the policy.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {readOnlyReason ? 'Close' : 'Cancel'}
          </Button>
          {!readOnlyReason && (
            <Button type="submit" form={FORM_ID} loading={busy} disabled={full}>
              {type ? 'Save leave type' : 'Add leave type'}
            </Button>
          )}
        </>
      }
    >
      <Form
        id={FORM_ID}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {readOnlyReason && <Alert tone="info">{readOnlyReason}</Alert>}
        {full && (
          <Alert tone="warning">{`You can have at most ${MAX_LEAVE_TYPES} leave types.`}</Alert>
        )}
        {formError && <Alert tone="danger">{formError}</Alert>}
        <div className={styles.pair}>
          <TextField
            label="Code"
            required
            maxLength={5}
            autoComplete="off"
            value={shown.code}
            onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            disabled={locked || !!type}
            error={errors.code}
            helper={
              type
                ? 'The code cannot be changed after it is created.'
                : '2 to 5 capital letters or digits. It must be new.'
            }
          />
          <TextField
            label="Name"
            required
            maxLength={TYPE_NAME_MAX + 10}
            autoComplete="off"
            value={shown.name}
            onChange={(e) => set('name', e.target.value)}
            disabled={locked}
            error={errors.name}
            helper={`2 to ${TYPE_NAME_MAX} characters. It must be new.`}
          />
        </div>
        <Select
          label="Kind"
          required
          value={shown.kind}
          onChange={(e) => pickKind(e.target.value as LeaveKind)}
          disabled={locked || system}
          error={errors.kind}
          helper={sysReason}
          options={LEAVE_KINDS.map((k) => ({ value: k, label: k }))}
        />
        <div className={styles.switches}>
          <Switch
            label="Paid"
            checked={shown.paid}
            onChange={(e) => set('paid', e.target.checked)}
            disabled={locked || system || !!fix.reasons.paid}
            helper={fix.reasons.paid ?? sysReason}
          />
          <Switch
            label="Uses a balance"
            checked={shown.usesBalance}
            onChange={(e) => set('usesBalance', e.target.checked)}
            disabled={locked || !!fix.reasons.usesBalance}
            helper={
              fix.reasons.usesBalance ??
              'The person has a number of days a year. Without a balance there is no limit.'
            }
          />
          <Switch
            label="Half day allowed"
            checked={shown.halfDay}
            onChange={(e) => set('halfDay', e.target.checked)}
            disabled={locked || !!fix.reasons.halfDay}
            helper={fix.reasons.halfDay}
          />
          <Switch
            label="Sandwich rule applies"
            checked={shown.sandwich}
            onChange={(e) => set('sandwich', e.target.checked)}
            disabled={locked}
            helper="Weekly offs and holidays between two leave days are counted too, when the school setting is on."
          />
          <Switch
            label="Statutory"
            checked={shown.statutory}
            onChange={(e) => set('statutory', e.target.checked)}
            disabled={locked || system || !!fix.reasons.statutory}
            helper={
              fix.reasons.statutory ??
              sysReason ??
              'Given by law, so it has no days a year on the policy.'
            }
          />
        </div>
        <div className={styles.pair}>
          <TextField
            label="Longest at a time (days)"
            inputMode="numeric"
            autoComplete="off"
            value={shown.maxAtOnce}
            onChange={(e) => set('maxAtOnce', e.target.value.replace(/[^\d]/g, ''))}
            disabled={locked}
            error={errors.maxAtOnce}
            helper="1 to 365. Leave blank for no limit."
          />
          <TextField
            label="Notice (days)"
            required
            inputMode="numeric"
            autoComplete="off"
            value={shown.noticeDays}
            onChange={(e) => set('noticeDays', e.target.value.replace(/[^\d]/g, ''))}
            disabled={locked}
            error={errors.noticeDays}
            helper="Apply this many days before. 0 to 60."
          />
          <TextField
            label="Back-dated up to (days)"
            required
            inputMode="numeric"
            autoComplete="off"
            value={shown.backdateDays}
            onChange={(e) => set('backdateDays', e.target.value.replace(/[^\d]/g, ''))}
            disabled={locked}
            error={errors.backdateDays}
            helper="Apply after the last day, up to this many days. 0 to 7."
          />
          <TextField
            label="Document needed after (days)"
            inputMode="numeric"
            autoComplete="off"
            value={shown.documentAfter}
            onChange={(e) => set('documentAfter', e.target.value.replace(/[^\d]/g, ''))}
            disabled={locked}
            error={errors.documentAfter}
            helper="A document is needed when the days go above this. Leave blank for never."
          />
          <Select
            label="Gender restriction"
            value={shown.gender}
            onChange={(e) => set('gender', e.target.value as GenderRestriction)}
            disabled={locked || !!fix.reasons.gender}
            error={errors.gender}
            helper={fix.reasons.gender}
            options={GENDER_RESTRICTIONS.map((g) => ({ value: g, label: GENDER_LABEL[g] }))}
          />
          <TextField
            label="Sort order"
            required
            inputMode="numeric"
            autoComplete="off"
            value={shown.sort}
            onChange={(e) => set('sort', e.target.value.replace(/[^\d]/g, ''))}
            disabled={locked}
            error={errors.sort}
            helper="1 to 20. Smaller numbers come first."
          />
        </div>
        <Switch
          label={shown.active ? 'Active' : 'Off'}
          checked={shown.active}
          onChange={(e) => set('active', e.target.checked)}
          disabled={locked || (inUse && shown.active)}
          helper={
            inUse && shown.active
              ? 'Pending applications use this type.'
              : shown.active
                ? 'Staff can apply for this leave.'
                : 'Staff cannot apply for this leave. Old leave stays.'
          }
        />
      </Form>
    </Drawer>
  );
}
