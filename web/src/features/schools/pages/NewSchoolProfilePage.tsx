import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { WizardActions } from '@/components/layout/WizardActions';
import { Form, Radio, RadioGroup, Select } from '@/components/ui';
import {
  CAMPUS_LABELS,
  CAMPUS_TYPES,
  checkRanges,
  INTAKE_LABELS,
  INTAKE_TYPES,
  MANAGEMENT_LABELS,
  MANAGEMENT_TYPES,
  MINORITY_HINT,
  PRESETS,
  type ClassRange,
  type RangeCheck,
} from '@/domain/school';
import { useDocumentTitle } from '@/lib/hooks';
import { profileSaved, type NewSchoolProfile } from '../newSchoolSlice';
import { ClassRangesEditor } from '../parts/ClassRangesEditor';
import { NewSchoolFrame, NEW_SCHOOL_PATHS } from '../parts/NewSchoolFrame';
import styles from '../schools.module.css';

type FormValues = Pick<NewSchoolProfile, 'management' | 'campus' | 'intake'>;

/** Flow 4, screen 3: New school, step 2 of 4. Boards and classes, management, campus and intake. */
export function NewSchoolProfilePage() {
  useDocumentTitle('New school');
  const hasBasics = useAppSelector((s) => !!s.newSchool.basics);
  if (!hasBasics) return <Navigate to={NEW_SCHOOL_PATHS[0]} replace />;
  return (
    <NewSchoolFrame step={1} title="School profile" subtitle="Say which classes and boards the campus runs.">
      {() => <ProfileForm />}
    </NewSchoolFrame>
  );
}

function ProfileForm() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const saved = useAppSelector((s) => s.newSchool.profile);
  const [ranges, setRanges] = useState<ClassRange[]>(saved?.ranges ?? []);
  const [check, setCheck] = useState<RangeCheck | null>(null);
  const [preset, setPreset] = useState('');

  const { register, handleSubmit, watch } = useForm<FormValues>({
    defaultValues: {
      management: saved?.management ?? 'private_unaided',
      campus: saved?.campus ?? 'day',
      intake: saved?.intake ?? 'coed',
    },
  });
  const management = watch('management');

  const onRanges = (next: ClassRange[]) => {
    setRanges(next);
    setPreset('');
    if (check) setCheck(checkRanges(next));
  };

  const onPreset = (key: string) => {
    setPreset(key);
    const found = PRESETS.find((p) => p.key === key);
    if (!found) return;
    const next = found.ranges.map((r) => ({ ...r }));
    setRanges(next);
    setCheck(null);
  };

  const onSubmit = handleSubmit((values) => {
    const result = checkRanges(ranges);
    setCheck(result);
    if (result.general || result.rows.some(Boolean)) return;
    dispatch(profileSaved({ ranges, ...values }));
    navigate(NEW_SCHOOL_PATHS[2]);
  });

  return (
    <Form onSubmit={onSubmit}>
      <section className={styles.stack} aria-labelledby="profile-classes">
        <h2 id="profile-classes" className={styles.formTitle}>
          Boards and classes
        </h2>
        <Select
          label="Start from a ready set"
          value={preset}
          onChange={(e) => onPreset(e.target.value)}
          placeholder="Choose a set, or add the rows yourself"
          options={PRESETS.map((p) => ({ value: p.key, label: p.label }))}
          helper="Fills the rows below. You can change them."
        />
        <ClassRangesEditor value={ranges} onChange={onRanges} check={check} />
      </section>

      <RadioGroup legend="Management type">
        {MANAGEMENT_TYPES.map((m) => (
          <Radio key={m} {...register('management')} value={m} label={MANAGEMENT_LABELS[m]} helper={m === 'minority_unaided' && management === m ? MINORITY_HINT : undefined} />
        ))}
      </RadioGroup>
      <RadioGroup legend="Campus type" inline>
        {CAMPUS_TYPES.map((c) => (
          <Radio key={c} {...register('campus')} value={c} label={CAMPUS_LABELS[c]} />
        ))}
      </RadioGroup>
      <RadioGroup legend="Students" inline>
        {INTAKE_TYPES.map((t) => (
          <Radio key={t} {...register('intake')} value={t} label={INTAKE_LABELS[t]} />
        ))}
      </RadioGroup>

      <WizardActions backTo={NEW_SCHOOL_PATHS[0]} />
    </Form>
  );
}
