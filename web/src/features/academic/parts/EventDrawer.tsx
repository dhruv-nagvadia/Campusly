import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { YearDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useAddEventMutation } from '@/api/endpoints/academic';
import { Alert, Button, Drawer, Form, Switch, TextField, useToast } from '@/components/ui';
import { EVENT_NAME_MAX, EVENT_NOTE_MAX } from '@/domain/academic';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { eventSchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'event-form';

interface FormValues {
  name: string;
  date: string;
  note: string;
  noTeaching: boolean;
}

/** Flow 6, screen 7: Add a school event (sports day, parent meeting). "No teaching" keeps the timetable free that day. */
export function EventDrawer({ schoolId, year, onClose }: { schoolId: string; year: YearDto; onClose: () => void }) {
  const toast = useToast();
  const [add, { isLoading }] = useAddEventMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => eventSchema.safeParse(v)),
    defaultValues: { name: '', date: '', note: '', noTeaching: false },
  });

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await add({ schoolId, yearId: year.id, body: { name: v.name, date: v.date, note: v.note || undefined, noTeaching: v.noTeaching } }).unwrap();
      toast(`${v.name.trim()} added`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Add event"
      subtitle={`${year.schoolName} · ${year.name}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Add event
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Event name" required maxLength={EVENT_NAME_MAX} error={errors.name?.message} />
        <TextField {...register('date')} label="Date" type="date" required min={year.start} max={year.end} error={errors.date?.message} />
        <TextField {...register('note')} label="Note" maxLength={EVENT_NOTE_MAX} error={errors.note?.message} />
        <Switch {...register('noTeaching')} label="No teaching on this day" helper="Classes do not run, but the school is open." />
      </Form>
    </Drawer>
  );
}
