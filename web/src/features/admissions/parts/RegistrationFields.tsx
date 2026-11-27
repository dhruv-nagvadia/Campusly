import type { ReactNode } from 'react';
import type { AgeCheckDto, RegisterRequest } from '@/api/dto/admissions';
import { Alert, Checkbox, PhoneField, Select, TextField } from '@/components/ui';
import { CONSENT_EXTRAS, EXTRA_FIELD_LABELS, type ExtraField } from '@/domain/admissions';
import { INDIAN_STATES } from '@/domain/india';
import type { ClassKey } from '@/domain/school';
import { CATEGORIES, CWSN_TYPES, MOTHER_TONGUES, RELIGIONS, STUDENT_GENDER_LABELS, STUDENT_GENDERS, dateInWords, digitsOnly, type StudentGender } from '@/domain/students';
import { realDate } from '@/lib/validationStudents';
import { orUndefined, type FormErrors } from '../../students/forms';
import styles from '../admissions.module.css';

/** Everything the desk form and the parent form share: child, parents, address and the optional extras. */
export interface RegistrationFormState {
  firstName: string;
  middleName: string;
  lastName: string;
  gender: StudentGender | '';
  dob: string;
  classKey: ClassKey | '';
  prevName: string;
  prevTc: string;
  fatherName: string;
  fatherMobile: string;
  fatherJob: string;
  motherName: string;
  motherMobile: string;
  motherJob: string;
  guardianOn: boolean;
  guardianName: string;
  guardianMobile: string;
  guardianRelation: string;
  line1: string;
  area: string;
  city: string;
  state: string;
  pin: string;
  source: string;
  extras: Record<string, string>;
  extrasConsent: boolean;
}

export const emptyRegistration = (): RegistrationFormState => ({
  firstName: '',
  middleName: '',
  lastName: '',
  gender: '',
  dob: '',
  classKey: '',
  prevName: '',
  prevTc: '',
  fatherName: '',
  fatherMobile: '',
  fatherJob: '',
  motherName: '',
  motherMobile: '',
  motherJob: '',
  guardianOn: false,
  guardianName: '',
  guardianMobile: '',
  guardianRelation: '',
  line1: '',
  area: '',
  city: 'Ahmedabad',
  state: 'Gujarat',
  pin: '',
  source: '',
  extras: {},
  extrasConsent: false,
});

export type ChildBody = Omit<RegisterRequest, 'quota' | 'fee' | 'ageRelaxationReason' | 'enquiryId'>;

/** The request fields every registration sends. Empty optional fields are left out. */
export function childBody(f: RegistrationFormState, extrasOn: readonly string[]): ChildBody {
  const extras = Object.fromEntries(Object.entries(f.extras).filter(([k, v]) => extrasOn.includes(k) && v.trim() !== ''));
  const body: ChildBody = {
    firstName: f.firstName.trim(),
    lastName: f.lastName.trim(),
    gender: f.gender as StudentGender,
    dob: f.dob,
    classKey: f.classKey as ClassKey,
    address: { line1: f.line1.trim(), city: f.city.trim(), state: f.state, pin: f.pin.trim() },
    ...(orUndefined(f.middleName) ? { middleName: f.middleName.trim() } : {}),
    ...(f.prevName.trim() ? { previousSchool: { name: f.prevName.trim(), ...(orUndefined(f.prevTc) ? { tcNo: f.prevTc.trim() } : {}) } } : {}),
    ...(f.fatherName.trim() || f.fatherMobile.trim() ? { father: { name: f.fatherName.trim(), mobile: f.fatherMobile.trim(), ...(orUndefined(f.fatherJob) ? { occupation: f.fatherJob.trim() } : {}) } } : {}),
    ...(f.motherName.trim() || f.motherMobile.trim() ? { mother: { name: f.motherName.trim(), mobile: f.motherMobile.trim(), ...(orUndefined(f.motherJob) ? { occupation: f.motherJob.trim() } : {}) } } : {}),
    ...(f.guardianOn && (f.guardianName.trim() || f.guardianMobile.trim()) ? { guardian: { name: f.guardianName.trim(), mobile: f.guardianMobile.trim(), ...(orUndefined(f.guardianRelation) ? { relation: f.guardianRelation.trim() } : {}) } } : {}),
    ...(orUndefined(f.source) ? { source: f.source } : {}),
    ...(Object.keys(extras).length > 0 ? { extras, extrasConsent: f.extrasConsent } : {}),
  };
  if (orUndefined(f.area)) body.address.area = f.area.trim();
  return body;
}

/** Whether a field that needs the parent's consent has a value (so the consent tick is needed). */
export const needsConsent = (f: RegistrationFormState, extrasOn: readonly string[]): boolean =>
  extrasOn.some((k) => (CONSENT_EXTRAS as readonly string[]).includes(k) && (f.extras[k] ?? '').trim() !== '');

export const CONSENT_MISSING = 'Consent needed before saving this field';

interface Update {
  (patch: Partial<RegistrationFormState>): void;
}

interface FieldProps {
  form: RegistrationFormState;
  set: Update;
  errors: FormErrors;
  disabled?: boolean;
}

const err = (errors: FormErrors, key: string) => errors[key] || undefined;

interface ClassChoice {
  key: ClassKey;
  label: string;
  medium: string;
  minAge: number;
  free?: number;
}

/** Child block: names, gender, date of birth, class and previous school, with the age line. */
export function ChildFields({ form, set, errors, disabled, classes, today, age, ageNote }: FieldProps & { classes: ClassChoice[]; today: string; age: AgeCheckDto | null; ageNote?: ReactNode }) {
  const cls = classes.find((c) => c.key === form.classKey);
  const words = realDate(form.dob) ? dateInWords(form.dob) : '';
  return (
    <div className={styles.stack}>
      <div className={styles.triple}>
        <TextField label="First name" required value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} error={err(errors, 'firstName')} disabled={disabled} autoComplete="off" />
        <TextField label="Middle name" value={form.middleName} onChange={(e) => set({ middleName: e.target.value })} error={err(errors, 'middleName')} disabled={disabled} autoComplete="off" />
        <TextField label="Surname" required value={form.lastName} onChange={(e) => set({ lastName: e.target.value })} error={err(errors, 'lastName')} disabled={disabled} autoComplete="off" />
      </div>
      <div className={styles.triple}>
        <Select
          label="Gender"
          required
          value={form.gender}
          onChange={(e) => set({ gender: e.target.value as StudentGender })}
          error={err(errors, 'gender')}
          disabled={disabled}
          placeholder="Choose gender"
          options={STUDENT_GENDERS.map((g) => ({ value: g, label: STUDENT_GENDER_LABELS[g] }))}
        />
        <TextField label="Date of birth" type="date" required max={today} value={form.dob} onChange={(e) => set({ dob: e.target.value })} error={err(errors, 'dob')} helper={words || undefined} disabled={disabled} />
        <Select
          label="Class applying for"
          required
          value={form.classKey}
          onChange={(e) => set({ classKey: e.target.value as ClassKey })}
          error={err(errors, 'classKey')}
          disabled={disabled}
          placeholder="Choose a class"
          options={classes.map((c) => ({ value: c.key, label: c.free === undefined ? c.label : c.free > 0 ? `${c.label} (${c.free} seats free)` : `${c.label} (no seat)` }))}
        />
      </div>
      <div className={styles.pair}>
        <TextField label="Medium" value={cls?.medium ?? ''} disabled readOnly helper={cls ? 'Set by the school for this class' : 'Choose a class first'} />
        <TextField label="Previous school" value={form.prevName} onChange={(e) => set({ prevName: e.target.value })} error={err(errors, 'previousSchool.name')} disabled={disabled} helper="Leave empty for a first school" />
      </div>
      {form.prevName.trim() !== '' && <TextField label="TC number" value={form.prevTc} onChange={(e) => set({ prevTc: e.target.value })} error={err(errors, 'previousSchool.tcNo')} disabled={disabled} />}
      {age && (
        <Alert tone={age.status === 'below_minimum' ? 'warning' : age.status === 'above_usual' ? 'info' : 'success'}>
          {age.line}
          {age.status === 'above_usual' && '. Older than usual for this class.'}
          {age.status === 'eligible' && '.'}
        </Alert>
      )}
      {age?.belowMessage && <Alert tone="warning">{age.belowMessage}</Alert>}
      {ageNote}
    </div>
  );
}

/** Father, mother and (when the child lives with someone else) a guardian. */
export function ParentFields({ form, set, errors, disabled }: FieldProps) {
  return (
    <div className={styles.stack}>
      <div className={styles.triple}>
        <TextField label="Father's name" value={form.fatherName} onChange={(e) => set({ fatherName: e.target.value })} error={err(errors, 'father.name')} disabled={disabled} autoComplete="off" />
        <PhoneField label="Father's mobile" value={form.fatherMobile} onChange={(e) => set({ fatherMobile: e.target.value })} error={err(errors, 'father.mobile')} disabled={disabled} />
        <TextField label="Father's occupation" value={form.fatherJob} onChange={(e) => set({ fatherJob: e.target.value })} error={err(errors, 'father.occupation')} disabled={disabled} />
      </div>
      <div className={styles.triple}>
        <TextField label="Mother's name" value={form.motherName} onChange={(e) => set({ motherName: e.target.value })} error={err(errors, 'mother.name')} disabled={disabled} autoComplete="off" />
        <PhoneField label="Mother's mobile" value={form.motherMobile} onChange={(e) => set({ motherMobile: e.target.value })} error={err(errors, 'mother.mobile')} disabled={disabled} />
        <TextField label="Mother's occupation" value={form.motherJob} onChange={(e) => set({ motherJob: e.target.value })} error={err(errors, 'mother.occupation')} disabled={disabled} />
      </div>
      <Checkbox label="The child's guardian is someone else" checked={form.guardianOn} onChange={(e) => set({ guardianOn: e.target.checked })} disabled={disabled} />
      {form.guardianOn && (
        <div className={styles.triple}>
          <TextField label="Guardian's name" required value={form.guardianName} onChange={(e) => set({ guardianName: e.target.value })} error={err(errors, 'guardian.name')} disabled={disabled} autoComplete="off" />
          <PhoneField label="Guardian's mobile" required value={form.guardianMobile} onChange={(e) => set({ guardianMobile: e.target.value })} error={err(errors, 'guardian.mobile')} disabled={disabled} />
          <TextField label="Relation to the child" value={form.guardianRelation} onChange={(e) => set({ guardianRelation: e.target.value })} error={err(errors, 'guardian.relation')} disabled={disabled} />
        </div>
      )}
    </div>
  );
}

/** Current address. */
export function AddressBlock({ form, set, errors, disabled }: FieldProps) {
  return (
    <div className={styles.stack}>
      <TextField label="Address line 1" required value={form.line1} onChange={(e) => set({ line1: e.target.value })} error={err(errors, 'address.line1')} disabled={disabled} autoComplete="address-line1" />
      <div className={styles.pair}>
        <TextField label="Area" value={form.area} onChange={(e) => set({ area: e.target.value })} error={err(errors, 'address.area')} disabled={disabled} />
        <TextField label="City or town" required value={form.city} onChange={(e) => set({ city: e.target.value })} error={err(errors, 'address.city')} disabled={disabled} autoComplete="address-level2" />
        <Select
          label="State"
          required
          value={form.state}
          onChange={(e) => set({ state: e.target.value })}
          error={err(errors, 'address.state')}
          disabled={disabled}
          placeholder="Choose a state"
          options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
        />
        <TextField label="PIN code" required inputMode="numeric" maxLength={6} value={form.pin} onChange={(e) => set({ pin: digitsOnly(e.target.value) })} error={err(errors, 'address.pin')} disabled={disabled} autoComplete="postal-code" />
      </div>
    </div>
  );
}

const YES_NO = [
  { value: '', label: 'Not given' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];
const NOT_GIVEN = { value: '', label: 'Not given' };

/** The optional fields this school switched on in Admission settings, with the consent line for the sensitive ones. */
export function ExtrasFields({ form, set, errors, disabled, extras }: FieldProps & { extras: readonly string[] }) {
  const list = extras as ExtraField[];
  const setExtra = (key: string, value: string) => set({ extras: { ...form.extras, [key]: value } });
  const value = (key: string) => form.extras[key] ?? '';
  const consentNeeded = needsConsent(form, extras);
  const control = (key: ExtraField): ReactNode => {
    const label = EXTRA_FIELD_LABELS[key];
    const error = err(errors, `extras.${key}`);
    switch (key) {
      case 'category':
        return <Select key={key} label={label} value={value(key)} onChange={(e) => setExtra(key, e.target.value)} error={error} disabled={disabled} options={[NOT_GIVEN, ...CATEGORIES.map((c) => ({ value: c, label: c }))]} />;
      case 'religion':
        return <Select key={key} label={label} value={value(key)} onChange={(e) => setExtra(key, e.target.value)} error={error} disabled={disabled} options={[NOT_GIVEN, ...RELIGIONS.map((c) => ({ value: c, label: c }))]} />;
      case 'motherTongue':
        return <Select key={key} label={label} value={value(key)} onChange={(e) => setExtra(key, e.target.value)} error={error} disabled={disabled} options={[NOT_GIVEN, ...MOTHER_TONGUES.map((c) => ({ value: c, label: c }))]} />;
      case 'cwsn':
        return <Select key={key} label={label} value={value(key)} onChange={(e) => setExtra(key, e.target.value)} error={error} disabled={disabled} options={[{ value: '', label: 'Not applicable' }, ...CWSN_TYPES.map((c) => ({ value: c, label: c }))]} />;
      case 'bpl':
        return <Select key={key} label={label} value={value(key)} onChange={(e) => setExtra(key, e.target.value)} error={error} disabled={disabled} options={YES_NO} />;
      case 'aadhaar':
      case 'apaar':
        return <TextField key={key} label={label} inputMode="numeric" maxLength={14} value={value(key)} onChange={(e) => setExtra(key, e.target.value.replace(/[^\d ]/g, ''))} error={error} disabled={disabled} />;
      default:
        return <TextField key={key} label={label} value={value(key)} onChange={(e) => setExtra(key, e.target.value)} error={error} disabled={disabled} />;
    }
  };
  if (list.length === 0) return null;
  return (
    <div className={styles.stack}>
      <div className={styles.triple}>{list.map(control)}</div>
      {list.some((k) => (CONSENT_EXTRAS as readonly string[]).includes(k)) && (
        <Checkbox
          label="The parent agrees that the school keeps the category, religion, Aadhaar and APAAR details given here"
          checked={form.extrasConsent}
          onChange={(e) => set({ extrasConsent: e.target.checked })}
          disabled={disabled}
          error={err(errors, 'extrasConsent') ?? (consentNeeded && !form.extrasConsent && Object.values(errors).includes(CONSENT_MISSING) ? CONSENT_MISSING : undefined)}
        />
      )}
    </div>
  );
}
