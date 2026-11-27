import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorMessage } from '@/api/dto/common';
import type { DesignationDto, StructureDto } from '@/api/dto/staff';
import { useAddDesignationMutation, useEditDesignationMutation } from '@/api/endpoints/staff';
import { Alert, Button, Checkbox, Drawer, Form, Select, Switch, TextField, useToast } from '@/components/ui';
import { resolverFor } from '@/features/schools/resolver';
import { ACCESS_ROLE_LABELS, ACCESS_ROLES, createsLoop, DEFAULT_LEVEL, LEVEL_LABELS, LEVELS, RESTRICTED_ACCESS_ROLES, reportsToJunior, type AccessRole } from '@/domain/staff';
import { applyFieldErrors } from '@/lib/forms';
import { designationSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

const FORM_ID = 'designation-form';

interface FormValues {
  name: string;
  departmentId: string;
  level: number;
  reportsToId: string;
  role: AccessRole | '';
  teaching: boolean;
  police: boolean;
  applyToHolders: boolean;
}

interface DesignationDrawerProps {
  structure: StructureDto;
  /** The designation being changed, or undefined to add one. */
  designation?: DesignationDto;
  /** Department chosen on the page, used as the starting value for a new designation. */
  departmentId?: string;
  onClose: () => void;
}

/** Flow 5, screen 5: Add or change a designation: department, level, who it reports to and the default access role. */
export function DesignationDrawer({ structure, designation, departmentId, onClose }: DesignationDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddDesignationMutation();
  const [edit, editing] = useEditDesignationMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const busy = adding.isLoading || editing.isLoading;
  const isNew = !designation;

  const departments = structure.departments.filter((d) => d.scope === 'school' && d.on);
  const nodes = structure.designations.map((d) => ({ id: d.id, level: d.level, reportsToId: d.reportsToId }));

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>(
      (v) => designationSchema.safeParse(toInput(v)),
      (v): Record<string, string> => (designation && v.reportsToId && createsLoop(nodes, designation.id, v.reportsToId) ? { reportsToId: 'This would create a reporting loop' } : {}),
    ),
    defaultValues: {
      name: designation?.name ?? '',
      departmentId: designation?.departmentId ?? departmentId ?? '',
      level: designation?.level ?? DEFAULT_LEVEL,
      reportsToId: designation?.reportsToId ?? '',
      role: designation?.role ?? '',
      teaching: designation?.teaching ?? false,
      police: designation?.police ?? false,
      applyToHolders: false,
    },
  });

  const level = Number(watch('level'));
  const reportsToId = watch('reportsToId');
  const role = watch('role');
  const boss = structure.designations.find((d) => d.id === reportsToId);
  const junior = reportsToJunior(level, boss);
  const roleChanged = !isNew && role !== '' && role !== designation.role;
  const roles = ACCESS_ROLES.filter((r) => structure.can.restrictedRoles || !RESTRICTED_ACCESS_ROLES.includes(r) || r === designation?.role);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const body = { ...toInput(values), applyToHolders: roleChanged ? values.applyToHolders : undefined };
      if (designation) await edit({ schoolId: structure.schoolId, id: designation.id, body }).unwrap();
      else await add({ schoolId: structure.schoolId, body }).unwrap();
      toast(designation ? `${values.name.trim()} saved` : `${values.name.trim()} added`);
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
      title={isNew ? 'Add designation' : `Edit ${designation.name}`}
      subtitle={structure.schoolName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {isNew ? 'Add designation' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Designation name" required maxLength={60} error={errors.name?.message} />
        <Select
          {...register('departmentId')}
          label="Department"
          required
          placeholder="Choose a department"
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
          error={errors.departmentId?.message}
        />
        <div className={styles.pair}>
          <Select
            {...register('level', { valueAsNumber: true })}
            label="Level"
            required
            options={LEVELS.map((l) => ({ value: String(l), label: LEVEL_LABELS[l] ?? `Level ${l}` }))}
            helper="Level 1 is the most senior."
            error={errors.level?.message}
          />
          <Select
            {...register('reportsToId')}
            label="Reports to"
            placeholder="Nobody"
            options={[{ value: '', label: 'Nobody' }, ...structure.designations.filter((d) => d.id !== designation?.id).map((d) => ({ value: d.id, label: d.name }))]}
            error={errors.reportsToId?.message}
          />
        </div>
        {junior && <Alert tone="warning">{boss?.name} is a more junior level than this designation. You can still save it.</Alert>}
        <Select
          {...register('role')}
          label="Default access role"
          required
          placeholder="Choose a role"
          options={roles.map((r) => ({ value: r, label: ACCESS_ROLE_LABELS[r] }))}
          helper={structure.can.restrictedRoles ? 'What people with this designation can open in the app.' : 'Principal and Leadership can only be given by the Principal or a trustee.'}
          error={errors.role?.message}
        />
        {roleChanged && designation.staffCount > 0 && (
          <Alert tone="info">
            {designation.staffCount} {designation.staffCount === 1 ? 'person holds' : 'people hold'} this designation now. They keep their current access unless you apply the change to them.
            <Checkbox {...register('applyToHolders')} label={`Give the new role to the ${designation.staffCount} current ${designation.staffCount === 1 ? 'holder' : 'holders'}`} />
          </Alert>
        )}
        <Switch {...register('teaching')} label="Teaching role" helper="Counted as teaching staff and can be given periods." />
        <Switch {...register('police')} label="Police verification required" helper="A missing certificate is shown on the staff list and profile." />
      </Form>
    </Drawer>
  );
}

function toInput(v: FormValues) {
  return {
    name: v.name,
    departmentId: v.departmentId,
    level: Number(v.level),
    reportsToId: v.reportsToId || null,
    role: v.role as AccessRole,
    teaching: v.teaching,
    police: v.police,
  };
}
