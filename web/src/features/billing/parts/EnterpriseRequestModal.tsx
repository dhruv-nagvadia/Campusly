import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorMessage } from '@/api/dto/common';
import type { EnterpriseRequest } from '@/api/dto/billing';
import { useRequestEnterpriseMutation } from '@/api/endpoints/billing';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, Form, Modal, PhoneField, TextField, useToast } from '@/components/ui';
import { selectSession } from '@/features/session/sessionSlice';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { enterpriseRequestSchema } from '@/lib/validation';

interface EnterpriseRequestModalProps {
  schoolName: string;
  students: number;
  onClose: () => void;
}

/** Ask for an Enterprise price. The platform sets the price for the school; the Owner then pays like any other school. */
export function EnterpriseRequestModal({ schoolName, students, onClose }: EnterpriseRequestModalProps) {
  const toast = useToast();
  const session = useAppSelector(selectSession);
  const [send, { isLoading }] = useRequestEnterpriseMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EnterpriseRequest>({
    resolver: resolverFor<EnterpriseRequest>((v) => enterpriseRequestSchema.safeParse(v)),
    defaultValues: { schoolName, students, contactName: session?.user.name ?? '', mobile: '', note: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await send({ ...values, students: Number(values.students) }).unwrap();
      toast('Request sent. We will call you to agree the price.');
      onClose();
    } catch (e) {
      if (!applyFieldErrors<EnterpriseRequest>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Ask for an Enterprise price"
      description="Tell us about the school. We agree the price with you, then you pay like any other school."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void onSubmit()}>
            Send request
          </Button>
        </>
      }
    >
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('schoolName')} label="School name" error={errors.schoolName?.message} />
        <TextField {...register('students', { valueAsNumber: true })} label="Students" inputMode="numeric" error={errors.students?.message} />
        <TextField {...register('contactName')} label="Who should we call?" error={errors.contactName?.message} />
        <PhoneField {...register('mobile')} label="Mobile number" error={errors.mobile?.message} />
        <TextField {...register('note')} label="Anything we should know (optional)" error={errors.note?.message} />
      </Form>
    </Modal>
  );
}
