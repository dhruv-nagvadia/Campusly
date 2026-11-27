import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorMessage } from '@/api/dto/common';
import type { SchoolDetailsInput, SchoolDto } from '@/api/dto/school';
import { useEditSchoolMutation } from '@/api/endpoints/schools';
import { Alert, Button, Drawer, FileField, Form, Radio, RadioGroup, Select, TextField, useToast, type FileInfo } from '@/components/ui';
import { INDIAN_STATES } from '@/domain/india';
import {
  CAMPUS_LABELS,
  CAMPUS_TYPES,
  checkLogo,
  checkRanges,
  INTAKE_LABELS,
  INTAKE_TYPES,
  LOGO_ACCEPT,
  LOGO_ERROR,
  MANAGEMENT_LABELS,
  MANAGEMENT_TYPES,
  MINORITY_HINT,
  type CampusType,
  type ClassRange,
  type IntakeType,
  type ManagementType,
  type RangeCheck,
} from '@/domain/school';
import { applyFieldErrors } from '@/lib/forms';
import { schoolContactSchema, schoolDetailsSchema } from '@/lib/validation';
import { resolverFor } from '../resolver';
import styles from '../schools.module.css';
import { ClassRangesEditor } from './ClassRangesEditor';

const FORM_ID = 'edit-school-form';
const ASK_TRUSTEE = 'Ask a trustee to change this.';

interface FormValues {
  name: string;
  code: string;
  city: string;
  address: string;
  district: string;
  state: string;
  pin: string;
  phone: string;
  email: string;
  management: ManagementType;
  campus: CampusType;
  intake: IntakeType;
  udise: string;
  affiliationNo: string;
  schoolCode: string;
  recognitionNo: string;
  recognitionDate: string;
}

interface EditSchoolDrawerProps {
  school: SchoolDto;
  onClose: () => void;
}

/** Flow 4, screen 7: Edit school details. A Principal gets the limited version: contact details only. */
export function EditSchoolDrawer({ school, onClose }: EditSchoolDrawerProps) {
  const toast = useToast();
  const [save, { isLoading }] = useEditSchoolMutation();
  const contactOnly = school.can.edit === 'contact';
  const [ranges, setRanges] = useState<ClassRange[]>(school.ranges);
  const [rangeCheck, setRangeCheck] = useState<RangeCheck | null>(null);
  const [logo, setLogo] = useState<FileInfo | null>(school.logoName ? { name: school.logoName } : null);
  const [logoError, setLogoError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) =>
      contactOnly ? schoolContactSchema.safeParse(v) : schoolDetailsSchema.safeParse({ ...v, ranges, logoName: logo?.name ?? '' }),
    ),
    defaultValues: {
      name: school.name,
      code: school.code,
      city: school.city,
      address: school.address,
      district: school.district,
      state: school.state,
      pin: school.pin,
      phone: school.phone,
      email: school.email,
      management: school.management,
      campus: school.campus,
      intake: school.intake,
      udise: school.udise,
      affiliationNo: school.affiliationNo,
      schoolCode: school.schoolCode,
      recognitionNo: school.recognitionNo,
      recognitionDate: school.recognitionDate,
    },
  });

  const onRanges = (next: ClassRange[]) => {
    setRanges(next);
    if (rangeCheck) setRangeCheck(checkRanges(next));
  };

  const onLogo = (file: File | null) => {
    if (file && checkLogo(file.name, file.size)) {
      setLogoError(LOGO_ERROR);
      return;
    }
    setLogoError(undefined);
    setLogo(file);
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (contactOnly) {
        const { address, district, state, pin, phone, email } = values;
        await save({ id: school.id, body: { address, district, state, pin, phone, email } }).unwrap();
      } else {
        const check = checkRanges(ranges);
        setRangeCheck(check);
        if (check.general || check.rows.some(Boolean)) return;
        const body: SchoolDetailsInput = { ...values, ranges, logoName: logo?.name ?? '' };
        await save({ id: school.id, body }).unwrap();
      }
      toast('School details saved');
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  // Fields a Principal cannot change are shown disabled with the reason beside them.
  const lock = (helper: string) => (contactOnly ? { disabled: true, helper: ASK_TRUSTEE } : { helper });
  const codeLocked = school.locks.code;

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      size="lg"
      title="Edit school details"
      subtitle={school.name}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Save changes
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {contactOnly && <Alert tone="info">As Principal you can change contact details and timings. Ask a trustee to change identifiers.</Alert>}

        <section className={styles.formSection} aria-labelledby="edit-basics">
          <h3 id="edit-basics" className={styles.formTitle}>
            Basics
          </h3>
          <TextField {...register('name')} label="School name" required autoComplete="off" error={errors.name?.message} {...lock('Shown to staff, parents, on receipts and certificates.')} />
          <TextField
            {...register('code')}
            label="Short code"
            required
            autoCapitalize="characters"
            maxLength={4}
            autoComplete="off"
            error={errors.code?.message}
            {...(contactOnly || codeLocked
              ? { disabled: true, helper: contactOnly ? ASK_TRUSTEE : 'Locked because numbers have been issued.' }
              : { helper: 'Shown on admission and receipt numbers, for example BOP.' })}
          />
          <TextField {...register('city')} label="City" required autoComplete="off" error={errors.city?.message} {...lock('Used in the address block and reports.')} />
          <TextField {...register('address')} label="Address" autoComplete="off" error={errors.address?.message} />
          <div className={styles.pair}>
            <TextField {...register('district')} label="District" autoComplete="off" error={errors.district?.message} />
            <Select {...register('state')} label="State" placeholder="Choose the state" options={INDIAN_STATES.map((s) => ({ value: s, label: s }))} error={errors.state?.message} />
          </div>
          <div className={styles.pair}>
            <TextField {...register('pin')} label="PIN code" inputMode="numeric" maxLength={6} autoComplete="off" error={errors.pin?.message} />
            <TextField {...register('phone')} label="Phone" type="tel" autoComplete="off" helper="Parents see this number." error={errors.phone?.message} />
          </div>
          <TextField {...register('email')} label="Email" type="email" autoComplete="off" error={errors.email?.message} />
          <FileField
            label="School logo"
            file={logo}
            onFile={onLogo}
            accept={LOGO_ACCEPT}
            disabled={contactOnly}
            helper={contactOnly ? ASK_TRUSTEE : LOGO_ERROR}
            error={logoError}
          />
        </section>

        <section className={styles.formSection} aria-labelledby="edit-boards">
          <h3 id="edit-boards" className={styles.formTitle}>
            Boards and classes
          </h3>
          <ClassRangesEditor value={ranges} onChange={onRanges} check={rangeCheck} disabled={contactOnly} />
          {contactOnly ? <p className={styles.muted}>{ASK_TRUSTEE}</p> : <p className={styles.muted}>Changing a range never removes existing classes or students.</p>}
          <RadioGroup legend="Management type" error={errors.management?.message}>
            {MANAGEMENT_TYPES.map((m) => (
              <Radio
                key={m}
                {...register('management')}
                value={m}
                label={MANAGEMENT_LABELS[m]}
                disabled={contactOnly}
                helper={m === 'minority_unaided' ? MINORITY_HINT : undefined}
              />
            ))}
          </RadioGroup>
          <RadioGroup legend="Campus type" inline error={errors.campus?.message}>
            {CAMPUS_TYPES.map((c) => (
              <Radio key={c} {...register('campus')} value={c} label={CAMPUS_LABELS[c]} disabled={contactOnly} />
            ))}
          </RadioGroup>
          <RadioGroup legend="Students" inline error={errors.intake?.message}>
            {INTAKE_TYPES.map((t) => (
              <Radio key={t} {...register('intake')} value={t} label={INTAKE_LABELS[t]} disabled={contactOnly} />
            ))}
          </RadioGroup>
        </section>

        <section className={styles.formSection} aria-labelledby="edit-ids">
          <h3 id="edit-ids" className={styles.formTitle}>
            Identifiers
          </h3>
          <TextField
            {...register('udise')}
            label="UDISE+ code"
            inputMode="numeric"
            maxLength={11}
            autoComplete="off"
            error={errors.udise?.message}
            {...lock('11 digits. Needed before the school can go Live.')}
          />
          <div className={styles.pair}>
            <TextField {...register('affiliationNo')} label="Board affiliation number" autoCapitalize="characters" autoComplete="off" error={errors.affiliationNo?.message} {...lock('As printed on the affiliation letter.')} />
            <TextField {...register('schoolCode')} label="School code" autoCapitalize="characters" autoComplete="off" error={errors.schoolCode?.message} {...lock('Given by the board.')} />
          </div>
          <div className={styles.pair}>
            <TextField {...register('recognitionNo')} label="Recognition number" autoComplete="off" error={errors.recognitionNo?.message} {...lock('Used on transfer certificates.')} />
            <TextField {...register('recognitionDate')} label="Recognition date" type="date" error={errors.recognitionDate?.message} {...lock('Cannot be in the future.')} />
          </div>
        </section>
      </Form>
    </Drawer>
  );
}
