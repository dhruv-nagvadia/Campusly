import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { errorMessage } from '@/api/dto/common';
import { useLazyCheckTrustNameQuery } from '@/api/endpoints/onboarding';
import { useAppSelector } from '@/app/hooks';
import { WizardLayout } from '@/components/layout/WizardLayout';
import { Alert, Form, TextField } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { citySchema, panSchema, trustNameSchema } from '@/lib/validation';
import { WizardActions } from '@/components/layout/WizardActions';
import { useWizard } from '../useWizard';

const schema = z.object({ trustName: trustNameSchema, city: citySchema, pan: panSchema });
type FormValues = z.infer<typeof schema>;

/** Flow 2, screen 3: Trust basics (name, city, PAN). Every field says why we ask. */
export function TrustBasicsPage() {
  useDocumentTitle('Your Trust');
  const maskedMobile = useAppSelector((s) => s.onboarding.maskedMobile);
  const { data, saving, saveDraft, next } = useWizard(0);
  const [checkName, { isFetching: checking }] = useLazyCheckTrustNameQuery();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** "name|city" the person already saw the duplicate warning for. */
  const [warnedFor, setWarnedFor] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { trustName: data.trustName ?? '', city: data.city ?? '', pan: data.pan ?? '' },
  });

  const key = `${watch('trustName').trim()}|${watch('city').trim()}`;
  const duplicate = warnedFor !== null && warnedFor === key;

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    setSubmitting(true);
    try {
      // Same name and city only warns; a second press of the button goes on (brief section 10).
      if (!duplicate) {
        const { exists } = await checkName({ name: values.trustName, city: values.city }).unwrap();
        if (exists) {
          setWarnedFor(`${values.trustName}|${values.city}`);
          return;
        }
      }
      await next(values);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <WizardLayout step={0} title="Your Trust" subtitle="Three details to create your organization." who={maskedMobile && <>Verified {maskedMobile}</>}>
      <Form onSubmit={onSubmit}>
        {error && <Alert tone="danger">{error}</Alert>}
        {duplicate && (
          <Alert tone="warning">
            A Trust with this name in {getValues('city').trim()} already exists. Check it before you continue.
          </Alert>
        )}
        <TextField
          {...register('trustName')}
          label="Organization (Trust) name"
          required
          autoFocus
          autoComplete="organization"
          placeholder="Demo Education Trust"
          helper="Shown on your invoices and in messages to parents."
          error={errors.trustName?.message}
        />
        <TextField
          {...register('city')}
          label="City"
          required
          autoComplete="address-level2"
          placeholder="Ahmedabad"
          helper="Used to find duplicates and as the default place of supply for tax."
          error={errors.city?.message}
        />
        <TextField
          {...register('pan')}
          label="PAN of the Trust"
          required
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={10}
          placeholder="ABCTE1234F"
          helper="Needed for invoices and to give one free trial per Trust. We ask for the PAN card later to confirm it."
          error={errors.pan?.message}
        />
        <WizardActions
          onSaveDraft={() => void saveDraft(getValues())}
          saving={saving}
          nextLabel={duplicate ? 'Continue anyway' : 'Next'}
          nextLoading={submitting || checking}
        />
      </Form>
    </WizardLayout>
  );
}
