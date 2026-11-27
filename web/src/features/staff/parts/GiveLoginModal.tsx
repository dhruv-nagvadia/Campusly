import { useForm } from 'react-hook-form';
import { useState } from 'react';
import type { StaffDto } from '@/api/dto/staff';
import { errorMessage } from '@/api/dto/common';
import { useGiveStaffLoginMutation } from '@/api/endpoints/staff';
import { Alert, Button, Modal, PhoneField, TextField, useToast } from '@/components/ui';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { giveLoginSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

interface FormValues {
  mobile: string;
  email: string;
}

/** A person added with a shared number gets their own number later (a new phone, or one the school gives): they can now sign in. */
export function GiveLoginModal({ staff, onClose }: { staff: StaffDto; onClose: () => void }) {
  const toast = useToast();
  const [give, { isLoading }] = useGiveStaffLoginMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: resolverFor<FormValues>((v) => giveLoginSchema.safeParse(v)), defaultValues: { mobile: '', email: staff.email } });

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await give({ schoolId: staff.schoolId, staffId: staff.id, body: { mobile: v.mobile, email: v.email || undefined } }).unwrap();
      toast(`Invite sent to ${staff.name}`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors(e, setError)) setFormError(errorMessage(e));
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Give app login"
      description={`${staff.name} was added with a shared number. Enter the number that belongs to them and they get an invite to sign in.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={isLoading}>
            Send invite
          </Button>
        </div>
      }
    >
      <form className={styles.stack} onSubmit={(e) => void submit(e)} noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <PhoneField {...register('mobile')} label="Their own mobile number" required autoFocus helper="The invite and the sign-in code go to this number. The shared number stays out of the staff record." error={errors.mobile?.message} />
        <TextField {...register('email')} label="Email" type="email" autoComplete="off" error={errors.email?.message} />
      </form>
    </Modal>
  );
}
