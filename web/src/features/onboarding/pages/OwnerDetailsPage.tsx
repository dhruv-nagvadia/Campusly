import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { WizardLayout } from '@/components/layout/WizardLayout';
import { Alert, Form, TextField } from '@/components/ui';
import { formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { ownerEmailSchema, personNameSchema } from '@/lib/validation';
import { WizardActions } from '@/components/layout/WizardActions';
import { useWizard } from '../useWizard';

const schema = z.object({ ownerName: personNameSchema, ownerEmail: ownerEmailSchema });
type FormValues = z.infer<typeof schema>;

/** Flow 2, screen 4: Owner details. The mobile is the verified number and cannot be edited here. */
export function OwnerDetailsPage() {
  useDocumentTitle('Owner details');
  const { mobile, maskedMobile } = useAppSelector((s) => s.onboarding);
  const { data, saving, saveDraft, next, back } = useWizard(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ownerName: data.ownerName ?? '', ownerEmail: data.ownerEmail ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    setSubmitting(true);
    try {
      await next(values);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <WizardLayout step={1} title="Who owns this Trust?" subtitle="You become the owner and can invite others later." who={maskedMobile && <>Verified {maskedMobile}</>}>
      <Form onSubmit={onSubmit}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField
          {...register('ownerName')}
          label="Owner full name"
          required
          autoFocus
          autoComplete="name"
          placeholder="Aarav Sharma"
          helper="Printed on messages and used in the invite."
          error={errors.ownerName?.message}
        />
        <TextField
          label="Owner mobile"
          value={mobile ? formatMobile(mobile) : ''}
          readOnly
          disabled
          prefixNode="+91"
          suffixNode={<CheckCircle2 size={20} aria-label="Verified" />}
          helper="Verified. This is the owner sign-in. Only platform support can change it later."
        />
        <TextField
          {...register('ownerEmail')}
          label="Owner email"
          type="email"
          required
          autoComplete="email"
          placeholder="owner@demo-trust.example"
          helper="For sign-in by email and for invoices."
          error={errors.ownerEmail?.message}
        />
        <WizardActions backTo={back} onSaveDraft={() => void saveDraft(getValues())} saving={saving} nextLoading={submitting} />
      </Form>
    </WizardLayout>
  );
}
