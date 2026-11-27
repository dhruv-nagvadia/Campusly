import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { EnquiryDetailDto } from '@/api/dto/enquiries';
import { useBookVisitMutation, useGetVisitSlotsQuery } from '@/api/endpoints/enquiries';
import { Alert, Button, Checkbox, Form, Modal, Radio, RadioGroup, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { addDaysIso } from '@/domain/academic';
import { ENQUIRY_NOTE_MAX, SLOT_FULL, slotLabel } from '@/domain/enquiries';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { visitSchema } from '@/lib/validationEnquiries';
import styles from '../enquiries.module.css';

const FORM_ID = 'book-visit-form';

interface FormValues {
  date: string;
  slot: string;
  hostStaffId: string;
  note: string;
  overLimit: boolean;
}

interface BookVisitModalProps {
  schoolId: string;
  enquiry: EnquiryDetailDto;
  onClose: () => void;
}

/** Flow 10, screen 4: book a campus visit on a working day, in a time slot with seats left, with a host. */
export function BookVisitModal({ schoolId, enquiry, onClose }: BookVisitModalProps) {
  const toast = useToast();
  const [book, { isLoading }] = useBookVisitMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const hostId = enquiry.hosts.find((h) => h.staffId === enquiry.ownerStaffId)?.staffId ?? enquiry.hosts[0]?.staffId ?? '';

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => visitSchema.safeParse({ date: v.date, slot: v.slot, hostStaffId: v.hostStaffId, note: v.note })),
    defaultValues: { date: addDaysIso(enquiry.today, 1), slot: '', hostStaffId: hostId, note: '', overLimit: false },
  });
  const date = watch('date');
  const slot = watch('slot');
  const overLimit = watch('overLimit');

  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= enquiry.today;
  const slots = useGetVisitSlotsQuery({ schoolId, date }, { skip: !dateOk });
  const info = dateOk ? slots.data : undefined;
  const chosen = info?.slots.find((s) => s.slot === slot);
  const anyFull = !!info?.slots.some((s) => s.full);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const picked = info?.slots.find((s) => s.slot === values.slot);
    if (picked?.full && !values.overLimit) {
      setFormError(SLOT_FULL(picked.booked, info?.limit ?? picked.booked));
      return;
    }
    try {
      const result = await book({
        schoolId,
        enquiryId: enquiry.id,
        body: { date: values.date, slot: values.slot, hostStaffId: values.hostStaffId, ...(values.note.trim() ? { note: values.note.trim() } : {}), ...(picked?.full ? { confirmOverLimit: true } : {}) },
      }).unwrap();
      toast(result.message);
      onClose();
    } catch (e) {
      if (errorCode(e) === 'SLOT_FULL') {
        setFormError(errorMessage(e));
        return;
      }
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      size="md"
      title="Book campus visit"
      description={`${enquiry.childName}, ${enquiry.parentName}. The parent gets a WhatsApp and SMS now and a reminder the evening before.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading} disabled={!!info && !info.working}>
            Book visit
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="warning">{formError}</Alert>}
        <TextField
          {...register('date', { onChange: () => setValue('slot', '') })}
          label="Date"
          type="date"
          required
          min={enquiry.today}
          helper="Working days only."
          error={errors.date?.message}
        />
        {dateOk && slots.isLoading && <Skeleton lines={3} />}
        {dateOk && slots.error && (
          <Alert
            tone="danger"
            title="We could not load the time slots"
            action={
              <Button size="sm" variant="secondary" onClick={() => void slots.refetch()}>
                Try again
              </Button>
            }
          >
            {errorMessage(slots.error)}
          </Alert>
        )}
        {info && !info.working && <Alert tone="warning">{info.reason ?? 'The school is not open on this day. Choose another date.'}</Alert>}
        {info?.working && (
          <>
            <RadioGroup legend="Time slot" error={errors.slot?.message}>
              {info.slots.map((s) => (
                <Radio
                  key={s.slot}
                  {...register('slot')}
                  value={s.slot}
                  disabled={s.full && !overLimit}
                  label={`${slotLabel(s.slot)} · ${s.full ? `Full (${s.booked} of ${info.limit})` : `${s.left} ${s.left === 1 ? 'seat' : 'seats'} left`}`}
                />
              ))}
            </RadioGroup>
            {anyFull && (
              <Checkbox
                {...register('overLimit')}
                label="Book a full slot anyway"
                helper={`Full slots are locked until you tick this. The limit is ${info.limit} visits in a slot.`}
              />
            )}
            {chosen?.full && overLimit && <Alert tone="info">{SLOT_FULL(chosen.booked, info.limit)} You chose to book over the limit.</Alert>}
          </>
        )}
        <Select
          {...register('hostStaffId')}
          label="Host"
          required
          placeholder="Choose a host"
          options={enquiry.hosts.map((h) => ({ value: h.staffId, label: `${h.name} (${h.roleLabel})` }))}
          helper="The person who will receive the family."
          error={errors.hostStaffId?.message}
        />
        <TextArea {...register('note')} label="Note" maxLength={ENQUIRY_NOTE_MAX} rows={2} error={errors.note?.message} />
      </Form>
    </Modal>
  );
}
