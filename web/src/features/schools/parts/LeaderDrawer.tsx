import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { LeadershipDto } from '@/api/dto/school';
import { useAddLeaderMutation, useGetStaffOptionsQuery } from '@/api/endpoints/schools';
import { Alert, Button, Drawer, Form, Select, useToast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/forms';
import { LEADER_ROLE_LABELS, LEADER_ROLES, type ClassKey, type LeaderRole, type ScopeKind } from '@/domain/school';
import { addLeaderSchema } from '@/lib/validation';
import { resolverFor } from '../resolver';
import styles from '../schools.module.css';
import { PersonFields, type PersonFieldValues } from './PersonFields';

const FORM_ID = 'leader-form';

interface FormValues extends PersonFieldValues {
  role: LeaderRole | '';
  scope: ScopeKind;
  scopeFrom: ClassKey | '';
  scopeTo: ClassKey | '';
}

interface LeaderDrawerProps {
  school: { id: string; name: string };
  leadership: Pick<LeadershipDto, 'scopes' | 'classes'>;
  onClose: () => void;
}

/** Flow 4, screen 12: Add leader (Vice Principal, Section Head or Coordinator) with a scope. */
export function LeaderDrawer({ school, leadership, onClose }: LeaderDrawerProps) {
  const toast = useToast();
  const [add, { isLoading }] = useAddLeaderMutation();
  const staff = useGetStaffOptionsQuery(school.id);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => addLeaderSchema.safeParse({ ...v, scopeFrom: v.scopeFrom || undefined, scopeTo: v.scopeTo || undefined })),
    defaultValues: { mode: 'existing', staffId: '', name: '', mobile: '', role: '', scope: 'whole', scopeFrom: '', scopeTo: '' },
  });
  const mode = watch('mode');
  const scope = watch('scope');
  const classOptions = leadership.classes.map((c) => ({ value: c.key, label: c.label }));

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const role = values.role as LeaderRole;
      await add({
        id: school.id,
        body: {
          mode: values.mode,
          staffId: values.staffId,
          name: values.name,
          mobile: values.mobile,
          role,
          scope: values.scope,
          scopeFrom: values.scope === 'custom' ? (values.scopeFrom as ClassKey) : undefined,
          scopeTo: values.scope === 'custom' ? (values.scopeTo as ClassKey) : undefined,
        },
      }).unwrap();
      const name = staff.data?.find((o) => o.staffId === values.staffId)?.name ?? 'The leader';
      toast(`${name} added as ${LEADER_ROLE_LABELS[role]}`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Add leader"
      subtitle={`A Vice Principal, Section Head or Coordinator of ${school.name}.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Add leader
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select
          {...register('role')}
          label="Role"
          required
          placeholder="Choose a role"
          options={LEADER_ROLES.map((r) => ({ value: r, label: LEADER_ROLE_LABELS[r] }))}
          error={errors.role?.message}
        />
        <PersonFields<FormValues>
          register={register}
          errors={errors}
          mode={mode}
          options={staff.data}
          allowNew={false}
          existingNote={
            <p className={styles.muted}>
              Not listed? A leader must be on the staff first, with their own mobile number. <Link to={`/schools/${school.id}/staff`}>Add them under Staff</Link>.
            </p>
          }
          loading={staff.isLoading}
          loadError={staff.error ? errorMessage(staff.error) : undefined}
        />
        <Select
          {...register('scope')}
          label="Scope"
          required
          options={leadership.scopes.map((s) => ({ value: s.kind, label: s.label }))}
          helper="The classes this leader looks after. Only scopes the school has classes for are listed."
          error={errors.scope?.message}
        />
        {scope === 'custom' && (
          <div className={styles.pair}>
            <Select {...register('scopeFrom')} label="From class" required placeholder="From" options={classOptions} error={errors.scopeFrom?.message} />
            <Select {...register('scopeTo')} label="To class" required placeholder="To" options={classOptions} error={errors.scopeTo?.message} />
          </div>
        )}
      </Form>
    </Drawer>
  );
}
