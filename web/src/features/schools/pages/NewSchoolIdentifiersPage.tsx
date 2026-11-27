import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { WizardActions } from '@/components/layout/WizardActions';
import { Alert, Form, TextField } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { schoolIdentifiersSchema } from '@/lib/validation';
import { identifiersSaved, type NewSchoolIdentifiers } from '../newSchoolSlice';
import { NewSchoolFrame, NEW_SCHOOL_PATHS } from '../parts/NewSchoolFrame';
import { resolverFor } from '../resolver';
import styles from '../schools.module.css';

/** Flow 4, screen 4: New school, step 3 of 4. Every identifier is optional now. */
export function NewSchoolIdentifiersPage() {
  useDocumentTitle('New school');
  const ready = useAppSelector((s) => !!s.newSchool.basics && !!s.newSchool.profile);
  if (!ready) return <Navigate to={NEW_SCHOOL_PATHS[0]} replace />;
  return (
    <NewSchoolFrame step={2} title="Identifiers" subtitle="Official codes of the school. You can add them later.">
      {() => <IdentifiersForm />}
    </NewSchoolFrame>
  );
}

function IdentifiersForm() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const saved = useAppSelector((s) => s.newSchool.identifiers);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NewSchoolIdentifiers>({
    resolver: resolverFor<NewSchoolIdentifiers>((v) => schoolIdentifiersSchema.safeParse(v)),
    defaultValues: {
      udise: saved?.udise ?? '',
      affiliationNo: saved?.affiliationNo ?? '',
      schoolCode: saved?.schoolCode ?? '',
      recognitionNo: saved?.recognitionNo ?? '',
      recognitionDate: saved?.recognitionDate ?? '',
    },
  });

  const onSubmit = handleSubmit((values) => {
    dispatch(identifiersSaved(values));
    navigate(NEW_SCHOOL_PATHS[3]);
  });

  return (
    <Form onSubmit={onSubmit}>
      <Alert tone="info">Nothing here is required to create the school. The UDISE+ code is needed before it can go Live.</Alert>
      <TextField {...register('udise')} label="UDISE+ code" inputMode="numeric" maxLength={11} autoComplete="off" autoFocus helper="11 digits." error={errors.udise?.message} />
      <div className={styles.pair}>
        <TextField {...register('affiliationNo')} label="Board affiliation number" autoCapitalize="characters" autoComplete="off" helper="As printed on the affiliation letter." error={errors.affiliationNo?.message} />
        <TextField {...register('schoolCode')} label="School code" autoCapitalize="characters" autoComplete="off" helper="Given by the board." error={errors.schoolCode?.message} />
      </div>
      <div className={styles.pair}>
        <TextField {...register('recognitionNo')} label="Recognition number" autoComplete="off" helper="Used on transfer certificates." error={errors.recognitionNo?.message} />
        <TextField {...register('recognitionDate')} label="Recognition date" type="date" error={errors.recognitionDate?.message} />
      </div>
      <p className={styles.muted}>Leave a field empty to add it later from the school’s Edit details.</p>
      <WizardActions backTo={NEW_SCHOOL_PATHS[1]} />
    </Form>
  );
}
