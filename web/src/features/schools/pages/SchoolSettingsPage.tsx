import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { SchoolDto, SchoolSettingsInput } from '@/api/dto/school';
import { useGetSchoolQuery, useSaveSchoolSettingsMutation } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, Checkbox, Form, PageHeader, Select, TextField, useToast } from '@/components/ui';
import {
  admissionNumber,
  employeeCode,
  MONTH_NAMES,
  receiptNumber,
  WEEK_DAYS,
  type WeekDay,
} from '@/domain/school';
import { applyFieldErrors } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { schoolSettingsSchema, schoolTimingsSchema } from '@/lib/validation';
import { resolverFor } from '../resolver';
import styles from '../schools.module.css';

const NUMBERS_LOCKED = 'Numbers have already been issued, so this prefix changes from next year.';
const ASK_TRUSTEE = 'Ask a trustee to change this.';

/** Flow 4, screen 8: School settings. Working days, timings, academic year start and number formats. */
export function SchoolSettingsPage() {
  const { schoolId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetSchoolQuery(schoolId);
  useDocumentTitle('School settings');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <SettingsForm school={data} />}
      </QueryState>
    </div>
  );
}

function SettingsForm({ school }: { school: SchoolDto }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [save, { isLoading }] = useSaveSchoolSettingsMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const timingsOnly = school.can.settings === 'timings';
  const archived = school.status === 'archived';
  const disabled = school.can.settings === 'none' || archived;
  const back = `/schools/${school.id}`;
  const s = school.settings;

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<SchoolSettingsInput>({
    resolver: resolverFor<SchoolSettingsInput>((v) =>
      timingsOnly ? schoolTimingsSchema.safeParse(v) : schoolSettingsSchema.safeParse(v),
    ),
    defaultValues: {
      workingDays: s.workingDays,
      startTime: s.startTime,
      endTime: s.endTime,
      yearStartMonth: s.yearStartMonth,
      admissionFormat: s.admissionFormat,
      receiptPrefix: s.receiptPrefix,
      receiptStart: s.receiptStart,
      employeePrefix: s.employeePrefix,
    },
  });

  const [format, prefix, start, employee] = watch(['admissionFormat', 'receiptPrefix', 'receiptStart', 'employeePrefix']);
  const numbersLocked = school.locks.numbers;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const body = timingsOnly ? { workingDays: values.workingDays, startTime: values.startTime, endTime: values.endTime } : values;
      await save({ id: school.id, body }).unwrap();
      toast('School settings saved');
      navigate(back);
    } catch (e) {
      if (!applyFieldErrors<SchoolSettingsInput>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  const lockedHelper = (helper: string) => (timingsOnly ? ASK_TRUSTEE : numbersLocked ? NUMBERS_LOCKED : helper);
  const lockedProps = { disabled: disabled || timingsOnly || numbersLocked };

  return (
    <>
      <PageHeader
        title="School settings"
        subtitle={school.name}
        breadcrumb={[{ label: school.name, to: back }, { label: 'School settings' }]}
      />
      {archived && <Alert tone="warning">This school is archived and read-only.</Alert>}
      {school.can.settings === 'none' && !archived && <Alert tone="info">You can view these settings but not change them.</Alert>}
      {timingsOnly && <Alert tone="info">As Principal you can change working days and timings. Ask a trustee to change the year start and number formats.</Alert>}

      <Form onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Card title="Working days and timings">
          <div className={styles.stack}>
            <fieldset className={styles.fieldset} disabled={disabled}>
              <legend className={styles.legend}>Working days</legend>
              <div className={styles.days}>
                {WEEK_DAYS.map((day: WeekDay) => (
                  <Checkbox key={day} {...register('workingDays')} value={day} label={day} />
                ))}
              </div>
              {errors.workingDays?.message && (
                <p role="alert" className={styles.rangeError}>
                  {errors.workingDays.message}
                </p>
              )}
            </fieldset>
            <div className={styles.pair}>
              <TextField {...register('startTime')} label="School starts" type="time" disabled={disabled} error={errors.startTime?.message} />
              <TextField {...register('endTime')} label="School ends" type="time" disabled={disabled} error={errors.endTime?.message} />
            </div>
          </div>
        </Card>

        <Card title="Academic year">
          <Select
            {...register('yearStartMonth', { valueAsNumber: true })}
            label="Year starts in"
            options={MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name }))}
            disabled={disabled || timingsOnly}
            helper={timingsOnly ? ASK_TRUSTEE : 'CBSE and ICSE usually start in April, GSEB in June. Applies to the next academic year you create.'}
            error={errors.yearStartMonth?.message}
          />
        </Card>

        <Card title="Number formats">
          <div className={styles.stack}>
            <TextField
              {...register('admissionFormat')}
              label="Admission number format"
              autoComplete="off"
              {...lockedProps}
              helper={lockedHelper('Use {YYYY} or {YY} for the year. It must end with the running number.')}
              error={errors.admissionFormat?.message}
            />
            <p className={styles.small}>Example: {admissionNumber(format || s.admissionFormat, new Date().getFullYear())}</p>
            <div className={styles.pair}>
              <TextField
                {...register('receiptPrefix')}
                label="Fee receipt prefix"
                autoCapitalize="characters"
                autoComplete="off"
                {...lockedProps}
                helper={lockedHelper('Capital letters, digits, - or /.')}
                error={errors.receiptPrefix?.message}
              />
              <TextField
                {...register('receiptStart', { valueAsNumber: true })}
                label="First receipt number"
                inputMode="numeric"
                autoComplete="off"
                {...lockedProps}
                helper={lockedHelper('A whole number from 1.')}
                error={errors.receiptStart?.message}
              />
            </div>
            <p className={styles.small}>Example: {receiptNumber(prefix || s.receiptPrefix, Number.isFinite(start) ? start : s.receiptStart)}</p>
            <TextField
              {...register('employeePrefix')}
              label="Employee code prefix"
              autoCapitalize="characters"
              autoComplete="off"
              {...lockedProps}
              helper={lockedHelper('2 to 6 letters or digits.')}
              error={errors.employeePrefix?.message}
            />
            <p className={styles.small}>Example: {employeeCode(employee || s.employeePrefix)}</p>
          </div>
        </Card>

        <div className={styles.pageActions}>
          <ButtonLink to={back} variant="secondary">
            {disabled ? 'Back' : 'Cancel'}
          </ButtonLink>
          {!disabled && (
            <Button type="submit" loading={isLoading}>
              Save settings
            </Button>
          )}
        </div>
      </Form>
    </>
  );
}
