import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useAssignPrincipalMutation, useGetStaffOptionsQuery, useReplacePrincipalMutation } from '@/api/endpoints/schools';
import { Alert, Button, Drawer, Form, TextField, useToast } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { applyFieldErrors } from '@/lib/forms';
import { assignPrincipalSchema } from '@/lib/validation';
import { resolverFor } from '../resolver';
import styles from '../schools.module.css';
import { PersonFields, type PersonFieldValues } from './PersonFields';

const FORM_ID = 'principal-form';

interface FormValues extends PersonFieldValues {
  effectiveDate: string;
}

interface PrincipalDrawerProps {
  school: { id: string; name: string };
  /** Name of the Principal being replaced; absent when assigning the first Principal. */
  replacing?: string;
  onClose: () => void;
}

/** Local date as yyyy-mm-dd. The server compares with today in India. */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Flow 4, screens 10 and 11: Assign Principal and Replace Principal share one form. */
export function PrincipalDrawer({ school, replacing, onClose }: PrincipalDrawerProps) {
  const toast = useToast();
  const [assign, { isLoading: assigning }] = useAssignPrincipalMutation();
  const [replace, { isLoading: replacingNow }] = useReplacePrincipalMutation();
  const staff = useGetStaffOptionsQuery(school.id);
  const busy = assigning || replacingNow;
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>(
      (v) => assignPrincipalSchema.safeParse(v),
      (v): Record<string, string> => (v.effectiveDate < todayIso() ? { effectiveDate: 'Pick today or a later date' } : {}),
    ),
    defaultValues: { mode: 'existing', staffId: '', name: '', mobile: '', effectiveDate: todayIso() },
  });
  const mode = watch('mode');

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const run = replacing ? replace : assign;
      await run({ id: school.id, body: values }).unwrap();
      const name = staff.data?.find((o) => o.staffId === values.staffId)?.name ?? 'The new Principal';
      toast(values.effectiveDate > todayIso() ? `${name} becomes Principal on ${formatDate(values.effectiveDate)}.` : `${name} is now Principal.`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={replacing ? 'Replace Principal' : 'Assign Principal'}
      subtitle={replacing ? `Hand over ${school.name} to a new Principal.` : `Choose who runs ${school.name}.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {replacing ? 'Replace Principal' : 'Assign Principal'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {replacing && (
          <Alert tone="warning">{replacing} will lose Principal access to this school on the chosen date. Their history is kept.</Alert>
        )}
        <PersonFields<FormValues>
          register={register}
          errors={errors}
          mode={mode}
          options={staff.data}
          loading={staff.isLoading}
          loadError={staff.error ? errorMessage(staff.error) : undefined}
          legend={replacing ? 'New Principal' : 'Principal'}
          allowNew={false}
          existingNote={
            <p className={styles.muted}>
              Not listed? The Principal must be on the staff first, with their own mobile number. <Link to={`/schools/${school.id}/staff`}>Add them under Staff</Link>.
            </p>
          }
        />
        <TextField label="Scope" value="Whole school" disabled readOnly helper="The Principal always covers the whole school." />
        <TextField
          {...register('effectiveDate')}
          label="Effective date"
          required
          type="date"
          min={todayIso()}
          helper={replacing ? 'Old Principal access ends on this date. Today is the default.' : 'Today or a later date.'}
          error={errors.effectiveDate?.message}
        />
      </Form>
    </Drawer>
  );
}
