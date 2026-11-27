import type { AddressDto } from '@/api/dto/students';
import { Select, TextField } from '@/components/ui';
import { INDIAN_STATES } from '@/domain/india';
import { orUndefined, type FormErrors } from '../forms';
import styles from '../students.module.css';

export interface AddressForm {
  line1: string;
  line2: string;
  area: string;
  city: string;
  district: string;
  state: string;
  pin: string;
}

export const emptyAddress = (state = ''): AddressForm => ({ line1: '', line2: '', area: '', city: '', district: '', state, pin: '' });

export const addressFormOf = (a: AddressDto | null | undefined): AddressForm =>
  a ? { line1: a.line1, line2: a.line2 ?? '', area: a.area ?? '', city: a.city, district: a.district ?? '', state: a.state, pin: a.pin } : emptyAddress();

export const addressBody = (a: AddressForm): AddressDto => ({
  line1: a.line1.trim(),
  line2: orUndefined(a.line2),
  area: orUndefined(a.area),
  city: a.city.trim(),
  district: orUndefined(a.district),
  state: a.state,
  pin: a.pin.trim(),
});

interface AddressFieldsProps {
  /** The error key of the address, for example "currentAddress" */
  name: string;
  value: AddressForm;
  onChange: (next: AddressForm) => void;
  errors: FormErrors;
  disabled?: boolean;
}

/** One postal address. Errors come as "<name>.line1" and so on. */
export function AddressFields({ name, value, onChange, errors, disabled }: AddressFieldsProps) {
  const set = (key: keyof AddressForm) => (v: string) => onChange({ ...value, [key]: v });
  const err = (key: keyof AddressForm) => errors[`${name}.${key}`];
  return (
    <div className={styles.stack}>
      <TextField label="Address line 1" required value={value.line1} onChange={(e) => set('line1')(e.target.value)} error={err('line1')} disabled={disabled} autoComplete="address-line1" />
      <TextField label="Address line 2" value={value.line2} onChange={(e) => set('line2')(e.target.value)} error={err('line2')} disabled={disabled} autoComplete="address-line2" />
      <div className={styles.pair}>
        <TextField label="Area" value={value.area} onChange={(e) => set('area')(e.target.value)} error={err('area')} disabled={disabled} />
        <TextField label="City or town" required value={value.city} onChange={(e) => set('city')(e.target.value)} error={err('city')} disabled={disabled} autoComplete="address-level2" />
        <TextField label="District" value={value.district} onChange={(e) => set('district')(e.target.value)} error={err('district')} disabled={disabled} />
        <Select
          label="State"
          required
          value={value.state}
          onChange={(e) => set('state')(e.target.value)}
          error={err('state')}
          disabled={disabled}
          placeholder="Choose a state"
          options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
        />
        <TextField label="PIN code" required inputMode="numeric" maxLength={6} value={value.pin} onChange={(e) => set('pin')(e.target.value.replace(/\D/g, ''))} error={err('pin')} disabled={disabled} autoComplete="postal-code" />
      </div>
    </div>
  );
}
