import type { GuardianDto, GuardianInput } from '@/api/dto/students';
import { Checkbox, PhoneField, Select, Switch, TextField } from '@/components/ui';
import { EDUCATION_LEVELS, GUARDIAN_RELATIONS, INCOME_BANDS } from '@/domain/students';
import { orUndefined, type FormErrors } from '../forms';
import styles from '../students.module.css';

export interface GuardianForm {
  name: string;
  relation: string;
  mobile: string;
  email: string;
  occupation: string;
  incomeBand: string;
  education: string;
  primary: boolean;
  emergency: boolean;
  canPickUp: boolean;
  receivesMessages: boolean;
}

export const emptyGuardian = (primary = false): GuardianForm => ({
  name: '',
  relation: '',
  mobile: '',
  email: '',
  occupation: '',
  incomeBand: '',
  education: '',
  primary,
  emergency: false,
  canPickUp: true,
  receivesMessages: true,
});

export const guardianFormOf = (g: GuardianDto): GuardianForm => ({
  name: g.name,
  relation: g.relation,
  mobile: g.mobile.replace(/\D/g, '').slice(-10),
  email: g.email ?? '',
  occupation: g.occupation ?? '',
  incomeBand: g.incomeBand ?? '',
  education: g.education ?? '',
  primary: g.primary,
  emergency: g.emergency,
  canPickUp: g.canPickUp,
  receivesMessages: g.receivesMessages,
});

export const guardianBody = (g: GuardianForm): GuardianInput => ({
  name: g.name.trim(),
  relation: g.relation,
  mobile: g.mobile,
  email: orUndefined(g.email),
  occupation: orUndefined(g.occupation),
  incomeBand: orUndefined(g.incomeBand),
  education: orUndefined(g.education),
  primary: g.primary,
  emergency: g.emergency,
  canPickUp: g.canPickUp,
  receivesMessages: g.receivesMessages,
});

interface GuardianFieldsProps {
  /** The error key of this guardian, for example "guardians.0"; empty for a single form */
  name: string;
  value: GuardianForm;
  onChange: (next: GuardianForm) => void;
  errors: FormErrors;
  disabled?: boolean;
  /** The mobile cannot be changed here; this is the reason shown under it */
  mobileLocked?: string;
  /** Helper text under the primary contact switch */
  primaryHelper?: string;
  /** Prefix for element ids when several guardians are on one page */
  idPrefix: string;
}

const NOT_GIVEN = { value: '', label: 'Not given' };

/** The fields of one guardian: contact, background and the four switches. */
export function GuardianFields({ name, value, onChange, errors, disabled, mobileLocked, primaryHelper, idPrefix }: GuardianFieldsProps) {
  const set = <K extends keyof GuardianForm>(key: K) => (v: GuardianForm[K]) => onChange({ ...value, [key]: v });
  const err = (key: string) => errors[name ? `${name}.${key}` : key];
  return (
    <div className={styles.stack}>
      <div className={styles.pair}>
        <TextField label="Guardian name" required value={value.name} onChange={(e) => set('name')(e.target.value)} error={err('name')} disabled={disabled} autoComplete="off" />
        <Select
          label="Relation"
          required
          value={value.relation}
          onChange={(e) => set('relation')(e.target.value)}
          error={err('relation')}
          disabled={disabled}
          placeholder="Choose a relation"
          options={GUARDIAN_RELATIONS.map((r) => ({ value: r, label: r }))}
        />
        <PhoneField
          label="Mobile number"
          required
          value={value.mobile}
          onChange={(e) => set('mobile')(e.target.value)}
          error={err('mobile')}
          disabled={disabled || mobileLocked !== undefined}
          helper={mobileLocked}
        />
        <TextField label="Email" type="email" value={value.email} onChange={(e) => set('email')(e.target.value)} error={err('email')} disabled={disabled} autoComplete="off" />
        <TextField label="Occupation" value={value.occupation} onChange={(e) => set('occupation')(e.target.value)} error={err('occupation')} disabled={disabled} />
        <Select
          label="Income band"
          value={value.incomeBand}
          onChange={(e) => set('incomeBand')(e.target.value)}
          error={err('incomeBand')}
          disabled={disabled}
          options={[NOT_GIVEN, ...INCOME_BANDS.map((b) => ({ value: b, label: b }))]}
        />
        <Select
          label="Education"
          value={value.education}
          onChange={(e) => set('education')(e.target.value)}
          error={err('education')}
          disabled={disabled}
          options={[NOT_GIVEN, ...EDUCATION_LEVELS.map((b) => ({ value: b, label: b }))]}
        />
      </div>
      <div className={styles.switches}>
        <Switch id={`${idPrefix}-primary`} label="Primary contact" helper={primaryHelper} checked={value.primary} onChange={(e) => set('primary')(e.target.checked)} disabled={disabled} />
        <Checkbox id={`${idPrefix}-emergency`} label="Emergency contact" checked={value.emergency} onChange={(e) => set('emergency')(e.target.checked)} disabled={disabled} />
        <Checkbox id={`${idPrefix}-pickup`} label="Can pick up the child" checked={value.canPickUp} onChange={(e) => set('canPickUp')(e.target.checked)} disabled={disabled} />
        <Checkbox id={`${idPrefix}-messages`} label="Receives messages" checked={value.receivesMessages} onChange={(e) => set('receivesMessages')(e.target.checked)} disabled={disabled} />
      </div>
      {err('primary') && (
        <p role="alert" className={styles.small}>
          {err('primary')}
        </p>
      )}
    </div>
  );
}
