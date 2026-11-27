import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorMessage } from '@/api/dto/common';
import type { DepartmentDto, StructureDto } from '@/api/dto/staff';
import { useAddDepartmentMutation, useEditDepartmentMutation } from '@/api/endpoints/staff';
import { Alert, Button, Checkbox, Drawer, Form, Radio, RadioGroup, TextField, useToast } from '@/components/ui';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { departmentSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

const FORM_ID = 'department-form';

interface FormValues {
  name: string;
  scope: 'school' | 'trust';
  everySchool: boolean;
  schools: string[];
}

interface DepartmentDrawerProps {
  structure: StructureDto;
  /** The department being changed, or undefined to add one. */
  department?: DepartmentDto;
  onClose: () => void;
}

/** Flow 5, screen 3: Add or rename a department. A Trust department is shared by schools and managed by the Trust. */
export function DepartmentDrawer({ structure, department, onClose }: DepartmentDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddDepartmentMutation();
  const [edit, editing] = useEditDepartmentMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const busy = adding.isLoading || editing.isLoading;
  const isNew = !department;

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => departmentSchema.safeParse(toInput(v))),
    defaultValues: {
      name: department?.name ?? '',
      scope: department?.scope ?? 'school',
      everySchool: department?.schools === undefined || department.schools === 'all',
      schools: Array.isArray(department?.schools) ? department.schools : [],
    },
  });
  const scope = watch('scope');
  const everySchool = watch('everySchool');
  const chosen = watch('schools');

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const body = { ...toInput(values), on: department?.on };
      if (department) await edit({ schoolId: structure.schoolId, id: department.id, body }).unwrap();
      else await add({ schoolId: structure.schoolId, body }).unwrap();
      toast(department ? `${values.name.trim()} saved` : `${values.name.trim()} added`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  const toggleSchool = (id: string, on: boolean) => setValue('schools', on ? [...chosen, id] : chosen.filter((x) => x !== id), { shouldValidate: true });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={isNew ? 'Add department' : `Edit ${department.name}`}
      subtitle={structure.schoolName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {isNew ? 'Add department' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Department name" required maxLength={60} error={errors.name?.message} helper={department?.template ? 'A standard department can be renamed but not deleted.' : undefined} />

        {isNew && structure.can.editTrust && (
          <RadioGroup legend="Who uses it" error={errors.scope?.message}>
            <Radio {...register('scope')} value="school" label="This school only" />
            <Radio {...register('scope')} value="trust" label="Trust department" helper="Shared by schools of the Trust. Only an Owner or Full access can change it." />
          </RadioGroup>
        )}

        {scope === 'trust' && structure.can.editTrust && (
          <fieldset className={styles.fieldset}>
            <legend className={styles.formTitle}>Applies to</legend>
            <Checkbox {...register('everySchool')} label="Every school of the Trust, including new ones" />
            {!everySchool && (
              <div className={styles.checkGrid}>
                {structure.trustSchools.map((s) => (
                  <Checkbox key={s.id} checked={chosen.includes(s.id)} onChange={(e) => toggleSchool(s.id, e.target.checked)} label={s.name} />
                ))}
              </div>
            )}
            {errors.schools?.message && <p className={styles.muted}>{String(errors.schools.message)}</p>}
          </fieldset>
        )}
      </Form>
    </Drawer>
  );
}

function toInput(v: FormValues) {
  return {
    name: v.name,
    scope: v.scope,
    schools: v.scope === 'trust' ? (v.everySchool ? ('all' as const) : v.schools) : undefined,
  };
}
