import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorMessage } from '@/api/dto/common';
import type { EnquiryDetailDto } from '@/api/dto/enquiries';
import { useMarkEnquiryLostMutation } from '@/api/endpoints/enquiries';
import { Alert, Button, Form, Modal, Select, TextArea, useToast } from '@/components/ui';
import { LOST_REASONS } from '@/domain/admissions';
import { ENQUIRY_NOTE_MAX, LOST_REASON_REQUIRED } from '@/domain/enquiries';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { lostSchema } from '@/lib/validationEnquiries';
import styles from '../enquiries.module.css';

const FORM_ID = 'lost-form';

interface FormValues {
  reason: string;
  note: string;
}

interface LostModalProps {
  schoolId: string;
  enquiry: EnquiryDetailDto;
  onClose: () => void;
}

/** Flow 10, screen 3: Mark lost needs a reason. A lost enquiry is final: if the parent returns, add a new enquiry. */
export function LostModal({ schoolId, enquiry, onClose }: LostModalProps) {
  const toast = useToast();
  const [markLost, { isLoading }] = useMarkEnquiryLostMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => lostSchema.safeParse({ reason: v.reason || undefined, note: v.note })),
    defaultValues: { reason: '', note: '' },
  });
  const reason = watch('reason');

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await markLost({ schoolId, enquiryId: enquiry.id, body: { reason: values.reason, ...(values.note.trim() ? { note: values.note.trim() } : {}) } }).unwrap();
      toast(result.message);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Mark lost"
      description={`${enquiry.childName} will leave the board. If the parent comes back, add a new enquiry.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} variant="danger" loading={isLoading}>
            Mark lost
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select
          {...register('reason')}
          label="Reason"
          required
          placeholder={LOST_REASON_REQUIRED}
          options={LOST_REASONS.map((r) => ({ value: r, label: r }))}
          error={errors.reason?.message}
        />
        <TextArea {...register('note')} label="Note" required={reason === 'Other'} maxLength={ENQUIRY_NOTE_MAX} rows={3} error={errors.note?.message} />
      </Form>
    </Modal>
  );
}
