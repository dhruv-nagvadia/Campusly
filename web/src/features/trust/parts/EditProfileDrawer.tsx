import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { errorMessage } from '@/api/dto/common';
import type { TrustProfileDto } from '@/api/dto/trust';
import { useSaveTrustProfileMutation } from '@/api/endpoints/trust';
import { Alert, Button, Drawer, FileField, Form, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { INDIAN_STATES } from '@/domain/india';
import { REGISTERED_AS, REGISTERED_AS_LABELS } from '@/domain/documents';
import { applyFieldErrors } from '@/lib/forms';
import { trustProfileSchema } from '@/lib/validation';
import styles from '../trust.module.css';

type FormInput = z.input<typeof trustProfileSchema>;
type FormOutput = z.output<typeof trustProfileSchema>;

const FORM_ID = 'trust-profile-form';
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (Dubai)' },
  { value: 'Asia/Singapore', label: 'Singapore Time' },
];

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'gu', label: 'Gujarati' },
  { value: 'hi', label: 'Hindi' },
];

function logoProblem(file: File): string | null {
  if (!/\.(png|jpe?g)$/i.test(file.name)) return 'This file type is not allowed. Choose a PNG or JPG.';
  if (file.size > MAX_LOGO_BYTES) return 'This file is larger than 2 MB.';
  return null;
}

interface EditProfileDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: TrustProfileDto;
}

/** Flow 3, screen 3: Edit Trust profile. Opened over the profile screen; closing without saving changes nothing. */
export function EditProfileDrawer({ open, onClose, profile }: EditProfileDrawerProps) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveTrustProfileMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<string | undefined>();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(trustProfileSchema),
    defaultValues: {
      registeredAs: profile.registeredAs ?? undefined,
      legalName: profile.legalName,
      registrationNo: profile.registrationNo,
      registrationDate: profile.registrationDate,
      pan: profile.pan,
      twelveAB: profile.twelveAB,
      eightyG: profile.eightyG,
      gstRegistered: profile.gstRegistered ?? undefined,
      gstin: profile.gstin,
      address: profile.address,
      city: profile.city,
      district: profile.district,
      pin: profile.pin,
      state: profile.state,
      officialEmail: profile.officialEmail,
      phone: profile.phone,
      website: profile.website,
      language: profile.language,
      timezone: profile.timezone,
      logoName: profile.logoName,
    },
  });

  const gst = watch('gstRegistered');
  const gstin = watch('gstin') ?? '';
  const pan = (watch('pan') ?? '').toUpperCase();
  const registeredAs = watch('registeredAs');
  const logoName = watch('logoName');
  const gstinMismatch = gst === true && gstin.length === 15 && pan.length === 10 && gstin.slice(2, 12).toUpperCase() !== pan;
  const typeChanged = !!profile.registeredAs && !!registeredAs && registeredAs !== profile.registeredAs;

  // The radios are controlled: `register` cannot turn the "true"/"false" of a radio into a boolean, and it left both unticked for a saved answer.
  const chooseGst = (value: boolean) => setValue('gstRegistered', value, { shouldDirty: true, shouldValidate: true });

  const onPickLogo = (file: File | null) => {
    if (file) {
      const problem = logoProblem(file);
      setLogoError(problem ?? undefined);
      if (problem) return;
    } else setLogoError(undefined);
    setLogoFile(file);
    setValue('logoName', file?.name ?? '', { shouldDirty: true });
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save({ ...values, gstin: values.gstRegistered ? values.gstin : '' }).unwrap();
      toast('Trust profile saved');
      onClose();
    } catch (e) {
      if (!applyFieldErrors(e, setError)) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      locked={isLoading}
      title="Edit Trust profile"
      subtitle="Legal details used on receipts, certificates and government filings."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Save profile
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <section className={styles.formSection} aria-labelledby="pf-identity">
          <h3 id="pf-identity" className={styles.formTitle}>
            Identity
          </h3>
          <Select
            {...register('registeredAs')}
            label="Registered as"
            required
            placeholder="Choose one"
            options={REGISTERED_AS.map((k) => ({ value: k, label: REGISTERED_AS_LABELS[k] }))}
            helper="Decides which documents we ask for."
            error={errors.registeredAs?.message}
          />
          {typeChanged && <Alert tone="info">Your document list will change. Documents you already uploaded are kept.</Alert>}
          <TextField {...register('legalName')} label="Trust legal name" required helper="Printed on receipts and certificates." error={errors.legalName?.message} />
          <div className={styles.pair}>
            <TextField {...register('registrationNo')} label="Registration number" required error={errors.registrationNo?.message} />
            <TextField {...register('registrationDate')} label="Registration date" type="date" error={errors.registrationDate?.message} />
          </div>
          <TextField {...register('pan')} label="PAN" required autoCapitalize="characters" maxLength={10} placeholder="ABCTE1234F" helper="Used on invoices and receipts." error={errors.pan?.message} />
          <div className={styles.pair}>
            <TextField {...register('twelveAB')} label="12AB number" helper="Needed for donation receipts." error={errors.twelveAB?.message} />
            <TextField {...register('eightyG')} label="80G number" helper="Needed for donation receipts." error={errors.eightyG?.message} />
          </div>
        </section>

        <section className={styles.formSection} aria-labelledby="pf-gst">
          <h3 id="pf-gst" className={styles.formTitle}>
            GST
          </h3>
          <RadioGroup legend="Is your Trust registered for GST?" inline error={errors.gstRegistered?.message}>
            <Radio label="Yes" name="gstRegistered" value="true" checked={gst === true} onChange={() => chooseGst(true)} />
            <Radio label="No" name="gstRegistered" value="false" checked={gst === false} onChange={() => chooseGst(false)} />
          </RadioGroup>
          {gst === true && (
            <>
              <TextField
                {...register('gstin')}
                label="GSTIN"
                required
                autoCapitalize="characters"
                maxLength={15}
                placeholder="24ABCTE1234F1Z5"
                helper="Named on our tax invoice when you are registered."
                error={errors.gstin?.message}
              />
              {gstinMismatch && <Alert tone="warning">GSTIN does not match your PAN</Alert>}
            </>
          )}
        </section>

        <section className={styles.formSection} aria-labelledby="pf-address">
          <h3 id="pf-address" className={styles.formTitle}>
            Address
          </h3>
          <TextField {...register('address')} label="Registered address" required autoComplete="street-address" error={errors.address?.message} />
          <div className={styles.pair}>
            <TextField {...register('city')} label="City" required autoComplete="address-level2" error={errors.city?.message} />
            <TextField {...register('district')} label="District" error={errors.district?.message} />
          </div>
          <div className={styles.pair}>
            <TextField {...register('pin')} label="PIN code" required inputMode="numeric" maxLength={6} autoComplete="postal-code" error={errors.pin?.message} />
            <Select
              {...register('state')}
              label="State"
              required
              placeholder="Choose the state"
              options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
              error={errors.state?.message}
            />
          </div>
        </section>

        <section className={styles.formSection} aria-labelledby="pf-contact">
          <h3 id="pf-contact" className={styles.formTitle}>
            Contact
          </h3>
          <TextField {...register('officialEmail')} label="Official email" type="email" helper="Invoices and notices go here." error={errors.officialEmail?.message} />
          <div className={styles.pair}>
            <TextField {...register('phone')} label="Phone" type="tel" error={errors.phone?.message} />
            <TextField {...register('website')} label="Website" type="url" placeholder="https://" error={errors.website?.message} />
          </div>
        </section>

        <section className={styles.formSection} aria-labelledby="pf-settings">
          <h3 id="pf-settings" className={styles.formTitle}>
            Settings
          </h3>
          <div className={styles.pair}>
            <Select {...register('language')} label="Default language" options={LANGUAGES} helper="New users open the app in this language." />
            <Select {...register('timezone')} label="Time zone" options={TIMEZONES} />
          </div>
          {logoName && !logoFile ? (
            <div>
              <p>
                <strong>Logo:</strong> {logoName}
              </p>
              <Button variant="ghost" size="sm" onClick={() => onPickLogo(null)}>
                Remove logo
              </Button>
            </div>
          ) : (
            <FileField label="Logo" file={logoFile} onFile={onPickLogo} accept=".png,.jpg,.jpeg" helper="PNG or JPG, up to 2 MB. Shown in the header, receipts and certificates." error={logoError} />
          )}
          <TextField label="Financial year" value="April to March" disabled readOnly helper="Fixed. Contact support to change it after money records exist." />
        </section>
      </Form>
    </Drawer>
  );
}
