import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { RulesDto } from '@/api/dto/substitutions';
import { useAddProxyExemptionMutation } from '@/api/endpoints/substitutions';
import { Alert, Button, Drawer, Select, TextField, useToast } from '@/components/ui';
import { EXEMPT_REASON_MAX, EXEMPT_REASON_MIN } from '@/domain/substitution';
import { exemptionSchema } from '@/lib/validationSubstitution';
import { istDay } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../rules.module.css';

const FIELDS = ['staffId', 'reason', 'from', 'to'] as const;

/** Flow 13e, screen E7: leave one teacher out of proxy suggestions for a time, with a reason. */
export function ExemptionDrawer({ schoolId, data, onClose }: { schoolId: string; data: RulesDto; onClose: () => void }) {
  const toast = useToast();
  const [add, { isLoading }] = useAddProxyExemptionMutation();
  const [staffId, setStaffId] = useState('');
  const [reason, setReason] = useState('');
  const [from, setFrom] = useState(istDay());
  const [to, setTo] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  // A person who is already left out is not offered again.
  const taken = new Set(data.exemptions.map((e) => e.staffId));
  const options = data.teachers.filter((t) => !taken.has(t.id)).map((t) => ({ value: t.id, label: `${t.name}, ${t.designation}` }));

  const submit = async () => {
    setFormError(null);
    const parsed = exemptionSchema.safeParse({ staffId, reason, from, to });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await add({ schoolId, body: { staffId: parsed.data.staffId, reason: parsed.data.reason, from: parsed.data.from, ...(parsed.data.to ? { to: parsed.data.to } : {}) } }).unwrap();
      toast('Exemption added');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          if ((FIELDS as readonly string[]).includes(name)) mapped[name] = msg;
          else rest.push(msg);
        }
        setErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={() => !isLoading && onClose()}
      locked={isLoading}
      title="Add a teacher"
      subtitle="This teacher is not suggested for proxies while the exemption lasts. Proxies already assigned stay."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" disabled={isLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Add teacher
          </Button>
        </div>
      }
    >
      <form
        noValidate
        className={styles.stack}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select
          label="Teacher"
          required
          placeholder="Pick a teacher"
          value={staffId}
          onChange={(e) => {
            setStaffId(e.target.value);
            setErrors((v) => ({ ...v, staffId: '' }));
          }}
          disabled={isLoading}
          options={options}
          error={errors.staffId || undefined}
          helper={options.length === 0 ? 'Every teacher is already left out.' : undefined}
        />
        <TextField
          label="Reason"
          required
          autoComplete="off"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors((v) => ({ ...v, reason: '' }));
          }}
          disabled={isLoading}
          error={errors.reason || undefined}
          helper={`${EXEMPT_REASON_MIN} to ${EXEMPT_REASON_MAX} characters. ${reason.trim().length} used.`}
        />
        <TextField
          label="From"
          type="date"
          required
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setErrors((v) => ({ ...v, from: '', to: '' }));
          }}
          disabled={isLoading}
          error={errors.from || undefined}
        />
        <TextField
          label="To"
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => {
            setTo(e.target.value);
            setErrors((v) => ({ ...v, to: '' }));
          }}
          disabled={isLoading}
          error={errors.to || undefined}
          helper="Leave blank to keep this teacher out until you remove it."
        />
      </form>
    </Drawer>
  );
}
