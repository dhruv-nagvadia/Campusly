import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { YearDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useAddHolidayMutation } from '@/api/endpoints/academic';
import { Alert, Button, Drawer, Form, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { HOLIDAY_NAME_MAX, HOLIDAY_TYPE_LABELS, HOLIDAY_TYPES, type HolidayType } from '@/domain/academic';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { holidaySchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'holiday-form';

interface FormValues {
  name: string;
  type: HolidayType;
  mode: 'day' | 'range';
  date: string;
  from: string;
  to: string;
}

const toInput = (v: FormValues) => ({ name: v.name, type: v.type, ...(v.mode === 'day' ? { date: v.date } : { from: v.from, to: v.to }) });

/** Flow 6, screen 6: Add a holiday, one day or a range (one holiday per working day). */
export function HolidayDrawer({ schoolId, year, onClose }: { schoolId: string; year: YearDto; onClose: () => void }) {
  const toast = useToast();
  const [add, { isLoading }] = useAddHolidayMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => holidaySchema.safeParse(toInput(v))),
    defaultValues: { name: '', type: 'school', mode: 'day', date: '', from: '', to: '' },
  });
  const mode = watch('mode');

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const res = await add({ schoolId, yearId: year.id, body: toInput(v) }).unwrap();
      toast(res.added === 1 ? `${v.name.trim()} added` : `${v.name.trim()} added for ${res.added} days`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  });

  const bounds = { min: year.start, max: year.end };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Add holiday"
      subtitle={`${year.schoolName} · ${year.name}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Add holiday
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Holiday name" required maxLength={HOLIDAY_NAME_MAX} error={errors.name?.message} />
        <Select {...register('type')} label="Type" required options={HOLIDAY_TYPES.map((t) => ({ value: t, label: HOLIDAY_TYPE_LABELS[t] }))} error={errors.type?.message} />
        <RadioGroup legend="Length">
          <Radio {...register('mode')} value="day" label="One day" />
          <Radio {...register('mode')} value="range" label="Several days" helper="One holiday for each working day. Sundays and weekly offs are skipped." />
        </RadioGroup>
        {mode === 'day' ? (
          <TextField {...register('date')} label="Date" type="date" required {...bounds} error={errors.date?.message} />
        ) : (
          <div className={styles.pair}>
            <TextField {...register('from')} label="First day" type="date" required {...bounds} error={errors.from?.message} />
            <TextField {...register('to')} label="Last day" type="date" required {...bounds} error={errors.to?.message} />
          </div>
        )}
      </Form>
    </Drawer>
  );
}
