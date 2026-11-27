import type { ReactNode } from 'react';
import type { FieldErrors, Path, UseFormRegister } from 'react-hook-form';
import type { StaffOptionDto } from '@/api/dto/school';
import { Alert, Radio, RadioGroup, Select, Skeleton, TextField } from '@/components/ui';

/** The fields every "choose a person" form has (Assign Principal, Replace Principal, Add leader). */
export interface PersonFieldValues {
  mode: 'existing' | 'new';
  staffId: string;
  name: string;
  mobile: string;
}

interface PersonFieldsProps<T extends PersonFieldValues> {
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
  mode: PersonFieldValues['mode'];
  options: StaffOptionDto[] | undefined;
  loading: boolean;
  /** Message when the staff list could not be loaded. */
  loadError?: string;
  /** Legend of the radio group. */
  legend?: string;
  /** False when the person must be on the staff already (Add leader): only the staff list is offered. */
  allowNew?: boolean;
  /** Shown under the staff list, for example a link to add the person under Staff. */
  existingNote?: ReactNode;
}

const optionLabel = (o: StaffOptionDto) =>
  `${o.name} · ${o.staffId} · ${o.designation}, ${o.schoolName}`;

/** Existing staff member or a new person (name and mobile). A mobile already on the platform reuses that person. */
export function PersonFields<T extends PersonFieldValues>({
  register,
  errors,
  mode,
  options,
  loading,
  loadError,
  legend = 'Who is it',
  allowNew = true,
  existingNote,
}: PersonFieldsProps<T>) {
  const e = errors as FieldErrors<PersonFieldValues>;
  const reg = (name: keyof PersonFieldValues) => register(name as Path<T>);
  return (
    <>
      {allowNew && (
        <RadioGroup legend={legend} inline>
          <Radio {...reg('mode')} value="existing" label="Existing staff member" />
          <Radio {...reg('mode')} value="new" label="Invite someone new" />
        </RadioGroup>
      )}
      {mode === 'existing' || !allowNew ? (
        loading ? (
          <Skeleton lines={2} />
        ) : loadError ? (
          <Alert tone="danger">{loadError}</Alert>
        ) : (
          <>
            <Select
              {...reg('staffId')}
              label="Staff member"
              required
              placeholder="Choose a staff member"
              options={(options ?? []).map((o) => ({ value: o.staffId, label: optionLabel(o) }))}
              helper="Staff of this Trust who have a mobile number on record."
              error={e.staffId?.message}
            />
            {existingNote}
          </>
        )
      ) : (
        <>
          <TextField
            {...reg('name')}
            label="Full name"
            required
            autoComplete="off"
            error={e.name?.message}
            helper="Shown in lists and in the invite message."
          />
          <TextField
            {...reg('mobile')}
            label="Mobile"
            required
            type="tel"
            inputMode="numeric"
            prefixNode="+91"
            autoComplete="off"
            error={e.mobile?.message}
            helper="The invite is sent here. If this number is already on Campusly, that person is used."
          />
        </>
      )}
    </>
  );
}
