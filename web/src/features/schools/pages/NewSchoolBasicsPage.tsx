import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useLazyCheckSchoolCodeQuery } from '@/api/endpoints/schools';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { WizardActions } from '@/components/layout/WizardActions';
import { Alert, FileField, Form, Select, TextField, type FileInfo } from '@/components/ui';
import { INDIAN_STATES } from '@/domain/india';
import { checkLogo, LOGO_ACCEPT, LOGO_ERROR } from '@/domain/school';
import { useDocumentTitle } from '@/lib/hooks';
import { schoolBasicsSchema } from '@/lib/validation';
import { resolverFor } from '../resolver';
import { NewSchoolFrame, NEW_SCHOOL_PATHS } from '../parts/NewSchoolFrame';
import { basicsSaved, type NewSchoolBasics } from '../newSchoolSlice';
import styles from '../schools.module.css';

const CODE_TAKEN = 'Another school uses this code';

/** Flow 4, screen 2: New school, step 1 of 4. Name, short code, city, optional address and logo. */
export function NewSchoolBasicsPage() {
  useDocumentTitle('New school');
  return (
    <NewSchoolFrame step={0} title="New school" subtitle="Name the campus and say where it is.">
      {(defaults) => <BasicsForm state={defaults.state} />}
    </NewSchoolFrame>
  );
}

function BasicsForm({ state }: { state: string }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const saved = useAppSelector((s) => s.newSchool.basics);
  const [checkCode, { isFetching }] = useLazyCheckSchoolCodeQuery();
  const [logo, setLogo] = useState<FileInfo | null>(saved?.logoName ? { name: saved.logoName } : null);
  const [logoError, setLogoError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError: setFieldError,
    setValue,
    formState: { errors },
  } = useForm<Omit<NewSchoolBasics, 'logoName'>>({
    resolver: resolverFor((v) => schoolBasicsSchema.safeParse({ ...v, logoName: logo?.name ?? '' })),
    defaultValues: {
      name: saved?.name ?? '',
      code: saved?.code ?? '',
      city: saved?.city ?? '',
      address: saved?.address ?? '',
      district: saved?.district ?? '',
      state: saved?.state ?? state,
      pin: saved?.pin ?? '',
      phone: saved?.phone ?? '',
      email: saved?.email ?? '',
    },
  });

  const onLogo = (file: File | null) => {
    if (file && checkLogo(file.name, file.size)) {
      setLogoError(LOGO_ERROR);
      return;
    }
    setLogoError(undefined);
    setLogo(file);
  };

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const code = values.code.trim().toUpperCase();
      const { available } = await checkCode({ code }).unwrap();
      if (!available) {
        setFieldError('code', { type: 'server', message: CODE_TAKEN });
        return;
      }
      dispatch(basicsSaved({ ...values, code, logoName: logo?.name ?? '' }));
      navigate(NEW_SCHOOL_PATHS[1]);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <Form onSubmit={onSubmit}>
      {error && <Alert tone="danger">{error}</Alert>}
      <TextField {...register('name')} label="School name" required autoFocus autoComplete="off" placeholder="Demo School Bopal" helper="Shown to staff and parents, on receipts and certificates." error={errors.name?.message} />
      <TextField
        {...register('code', { onChange: (e) => setValue('code', String(e.target.value).toUpperCase()) })}
        label="Short code"
        required
        autoCapitalize="characters"
        maxLength={4}
        autoComplete="off"
        placeholder="BOP"
        helper="Shown on admission and receipt numbers, for example BOP. It cannot change after a number is issued."
        error={errors.code?.message}
      />
      <TextField {...register('city')} label="City" required autoComplete="address-level2" placeholder="Ahmedabad" error={errors.city?.message} />

      <section className={styles.stack} aria-labelledby="basics-optional">
        <h2 id="basics-optional" className={styles.formTitle}>
          Address and contact
        </h2>
        <p className={styles.muted}>Optional now. The address, PIN code and phone are needed before the school goes Live.</p>
        <TextField {...register('address')} label="Address" autoComplete="off" error={errors.address?.message} />
        <div className={styles.pair}>
          <TextField {...register('district')} label="District" autoComplete="off" error={errors.district?.message} />
          <Select {...register('state')} label="State" placeholder="Choose the state" options={INDIAN_STATES.map((s) => ({ value: s, label: s }))} helper="Taken from your Trust profile." error={errors.state?.message} />
        </div>
        <div className={styles.pair}>
          <TextField {...register('pin')} label="PIN code" inputMode="numeric" maxLength={6} autoComplete="off" error={errors.pin?.message} />
          <TextField {...register('phone')} label="Phone" type="tel" autoComplete="off" helper="Parents see this number." error={errors.phone?.message} />
        </div>
        <TextField {...register('email')} label="Email" type="email" autoComplete="off" helper="Used for official notices." error={errors.email?.message} />
        <FileField label="School logo" file={logo} onFile={onLogo} accept={LOGO_ACCEPT} helper={LOGO_ERROR} error={logoError} />
      </section>

      <WizardActions backTo="/schools" nextLoading={isFetching} />
    </Form>
  );
}
