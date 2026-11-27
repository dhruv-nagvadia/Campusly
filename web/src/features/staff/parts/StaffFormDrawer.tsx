import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { StaffDto, StaffInput } from '@/api/dto/staff';
import { useAddStaffMutation, useEditStaffMutation, useGetStaffFormOptionsQuery, useLazyCheckStaffMobileQuery } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Checkbox, Drawer, Form, PhoneField, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { resolverFor } from '@/features/schools/resolver';
import { ACCESS_ROLE_LABELS, EMPLOYMENT_LABELS, EMPLOYMENT_TYPES, GENDER_LABELS, GENDERS, type AccessRole, type EmploymentType, type Gender } from '@/domain/staff';
import { applyFieldErrors } from '@/lib/forms';
import { normalizeMobile } from '@/lib/validation';
import { staffSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

const FORM_ID = 'staff-form';

interface FormValues {
  name: string;
  mobile: string;
  sharedNumber: boolean;
  email: string;
  gender: Gender | '';
  dob: string;
  address: string;
  departmentId: string;
  secondDepartmentId: string;
  designationId: string;
  employmentType: EmploymentType | '';
  joiningDate: string;
  employeeCode: string;
  qualifications: string;
  weeklyPeriodLimit: string;
  subjectIds: string[];
  pan: string;
  aadhaarLast4: string;
  consent: boolean;
  appAccess: 'invite' | 'none';
  role: AccessRole | '';
}

interface StaffFormDrawerProps {
  schoolId: string;
  /** The person being changed, or undefined to add someone. */
  staff?: StaffDto;
  onClose: () => void;
}

/** Flow 5, screen 8: Add or edit one person. Three parts: the person, the job, and app access with identity. */
export function StaffFormDrawer({ schoolId, staff, onClose }: StaffFormDrawerProps) {
  const toast = useToast();
  const options = useGetStaffFormOptionsQuery(schoolId);
  const [add, adding] = useAddStaffMutation();
  const [edit, editing] = useEditStaffMutation();
  const [checkMobile] = useLazyCheckStaffMobileQuery();
  const [formError, setFormError] = useState<string | null>(null);
  const [elsewhere, setElsewhere] = useState<string | null>(null);
  const [useExisting, setUseExisting] = useState(false);
  const busy = adding.isLoading || editing.isLoading;
  const isNew = !staff;
  const signedIn = staff?.access === 'active';

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => staffSchema.safeParse(toInput(v, false, false))),
    defaultValues: {
      name: staff?.name ?? '',
      mobile: staff?.mobile ?? '',
      sharedNumber: staff?.sharedNumber ?? false,
      email: staff?.email ?? '',
      gender: staff?.gender ?? '',
      dob: staff?.dob ?? '',
      address: staff?.address ?? '',
      departmentId: staff?.departmentId ?? '',
      secondDepartmentId: staff?.secondDepartmentId ?? '',
      designationId: staff?.designationId ?? '',
      employmentType: staff?.employmentType ?? '',
      joiningDate: staff?.joiningDate ?? '',
      employeeCode: '',
      qualifications: staff?.qualifications ?? '',
      weeklyPeriodLimit: staff?.weeklyPeriodLimit ? String(staff.weeklyPeriodLimit) : '',
      subjectIds: staff?.subjects.map((s) => s.id) ?? [],
      pan: '',
      aadhaarLast4: '',
      consent: staff?.identity.consent ?? false,
      appAccess: staff && (staff.access === 'none' || staff.access === 'no_login') ? 'none' : 'invite',
      role: staff?.roleChanged ? staff.role : '',
    },
  });

  const departmentId = watch('departmentId');
  const designationId = watch('designationId');
  const shared = watch('sharedNumber');
  const subjectIds = watch('subjectIds');
  const pan = watch('pan');
  const aadhaar = watch('aadhaarLast4');

  const data = options.data;
  const designation = data?.designations.find((d) => d.id === designationId);
  const designationChoices = (data?.designations ?? []).filter((d) => !departmentId || d.departmentId === departmentId);
  const noLogin = !!designation && !designation.appLogin;
  const inviteBlocked = shared || noLogin;
  const defaultRole = designation ? ACCESS_ROLE_LABELS[designation.role] : undefined;
  const showAccessChoice = isNew || staff?.access === 'none';

  const verifyMobile = async () => {
    const raw = getValues('mobile');
    const mobile = normalizeMobile(raw);
    if (getValues('sharedNumber') || !/^[6-9]\d{9}$/.test(mobile)) return;
    if (staff && normalizeMobile(staff.mobile) === mobile) return;
    try {
      const r = await checkMobile({ schoolId, mobile, exceptStaffId: staff?.id }).unwrap();
      setElsewhere(null);
      setUseExisting(false);
      if (r.state === 'here') setError('mobile', { type: 'server', message: `Already used by ${r.name}` });
      else if (r.state === 'elsewhere' && isNew) setElsewhere(`${r.name} already works at ${r.schoolName}. Add them to this school too? Their name and mobile stay the same.`);
      else if (r.state === 'elsewhere') setError('mobile', { type: 'server', message: `Already used by ${r.name}` });
      else clearErrors('mobile');
    } catch {
      // The submit checks again, so a failed look-up is not shown.
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const body = toInput(values, inviteBlocked, useExisting);
      const saved = staff ? await edit({ schoolId, staffId: staff.id, body }).unwrap() : await add({ schoolId, body }).unwrap();
      toast(staff ? `${saved.name} saved` : `${saved.name} added as ${saved.id}`);
      onClose();
    } catch (e) {
      if (errorCode(e) === 'PERSON_ELSEWHERE' && isApiError(e)) {
        setElsewhere(`${e.data.fields?.mobile ?? e.data.message} Add them to this school too?`);
        return;
      }
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  const mobile = register('mobile');

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      size="lg"
      title={staff ? `Edit ${staff.name}` : 'Add staff'}
      subtitle={staff ? staff.id : (data?.nextCode ? `Code ${data.nextCode} unless you enter another.` : undefined)}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy} disabled={options.isLoading || !!options.error}>
            {staff ? 'Save' : 'Add staff'}
          </Button>
        </div>
      }
    >
      <QueryState loading={options.isLoading} error={options.error} retry={() => void options.refetch()} lines={8}>
        <Form id={FORM_ID} onSubmit={onSubmit}>
          {formError && <Alert tone="danger">{formError}</Alert>}

          <section className={styles.formSection} aria-labelledby="sf-person">
            <h3 id="sf-person" className={styles.formTitle}>
              Person
            </h3>
            <TextField {...register('name')} label="Full name" required autoComplete="off" error={errors.name?.message} />
            <PhoneField
              {...mobile}
              onBlur={(e) => {
                void mobile.onBlur(e);
                void verifyMobile();
              }}
              label="Mobile number"
              required
              disabled={signedIn}
              helper={signedIn ? 'This person has signed in, so only they can change their number.' : shared ? 'A contact number only, for example a family member or the school phone.' : 'Used to sign in and to send the invite.'}
              error={errors.mobile?.message}
            />
            {elsewhere && (
              <Alert
                tone="info"
                action={
                  useExisting ? undefined : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setUseExisting(true);
                        clearErrors('mobile');
                      }}
                    >
                      Add to this school
                    </Button>
                  )
                }
              >
                {useExisting ? 'This person will be added to this school with the same login.' : elsewhere}
              </Alert>
            )}
            {isNew && <Checkbox {...register('sharedNumber')} label="This number does not belong to the person" helper="For a family, supervisor or school phone. They get no app login for now. When they have their own number, open their profile and choose Give app login." />}
            <div className={styles.pair}>
              <TextField {...register('email')} label="Email" type="email" autoComplete="off" error={errors.email?.message} />
              <Select {...register('gender')} label="Gender" placeholder="Choose" options={GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))} error={errors.gender?.message} />
            </div>
            <div className={styles.pair}>
              <TextField {...register('dob')} label="Date of birth" type="date" error={errors.dob?.message} />
              <TextField {...register('address')} label="Address" autoComplete="off" error={errors.address?.message} />
            </div>
          </section>

          <section className={styles.formSection} aria-labelledby="sf-job">
            <h3 id="sf-job" className={styles.formTitle}>
              Job
            </h3>
            <div className={styles.pair}>
              <Select
                {...register('departmentId', {
                  onChange: () => {
                    const keep = data?.designations.find((d) => d.id === getValues('designationId'));
                    if (keep && keep.departmentId !== getValues('departmentId')) setValue('designationId', '');
                  },
                })}
                label="Department"
                required
                placeholder="Choose a department"
                options={(data?.departments ?? []).map((d) => ({ value: d.id, label: d.scope === 'trust' ? `${d.name} (Trust)` : d.name }))}
                error={errors.departmentId?.message}
              />
              <Select
                {...register('designationId')}
                label="Designation"
                required
                placeholder="Choose a designation"
                options={designationChoices.map((d) => ({ value: d.id, label: d.name }))}
                helper={departmentId ? undefined : 'Choose a department first to narrow the list.'}
                error={errors.designationId?.message}
              />
            </div>
            <Select
              {...register('secondDepartmentId')}
              label="Second department"
              placeholder="None"
              options={[{ value: '', label: 'None' }, ...(data?.departments ?? []).filter((d) => d.id !== departmentId).map((d) => ({ value: d.id, label: d.name }))]}
              helper="For someone who works in two departments, for example a teacher who also helps in the Library."
              error={errors.secondDepartmentId?.message}
            />
            <div className={styles.pair}>
              <Select
                {...register('employmentType')}
                label="Employment type"
                required
                placeholder="Choose a type"
                options={EMPLOYMENT_TYPES.map((t) => ({ value: t, label: EMPLOYMENT_LABELS[t] }))}
                error={errors.employmentType?.message}
              />
              <TextField {...register('joiningDate')} label="Joining date" type="date" required error={errors.joiningDate?.message} />
            </div>
            <div className={styles.pair}>
              {isNew ? (
                <TextField {...register('employeeCode')} label="Employee code" placeholder={data?.nextCode} helper="Leave blank to use the next number." error={errors.employeeCode?.message} />
              ) : (
                <TextField label="Employee code" value={staff.id} disabled readOnly helper="A code never changes." />
              )}
              <TextField {...register('qualifications')} label="Qualifications" error={errors.qualifications?.message} />
            </div>
            {designation?.teaching && (
              <TextField
                {...register('weeklyPeriodLimit')}
                label="Weekly period limit"
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                helper="The most periods a week this teacher can be given. Used when the timetable is made."
                error={errors.weeklyPeriodLimit?.message}
              />
            )}
            {designation?.teaching && (data?.subjects.length ?? 0) > 0 && (
              <fieldset className={styles.fieldset}>
                <legend className={styles.formTitle}>Subjects they can teach</legend>
                <p className={styles.muted}>Used when classes are given to teachers. You can change it any time.</p>
                <div className={styles.checkGrid}>
                  {data?.subjects.map((s) => (
                    <Checkbox
                      key={s.id}
                      label={s.name}
                      checked={subjectIds.includes(s.id)}
                      onChange={(e) => setValue('subjectIds', e.target.checked ? [...subjectIds, s.id] : subjectIds.filter((x) => x !== s.id), { shouldDirty: true })}
                    />
                  ))}
                </div>
              </fieldset>
            )}
          </section>

          <section className={styles.formSection} aria-labelledby="sf-access">
            <h3 id="sf-access" className={styles.formTitle}>
              App access and identity
            </h3>
            {showAccessChoice && (
              <RadioGroup legend="App access" error={errors.appAccess?.message}>
                <Radio {...register('appAccess')} value="invite" label="Send an invite" disabled={inviteBlocked} helper={noLogin ? 'This designation has no app login.' : shared ? 'No login while the number is not their own.' : 'They get a text message with a link to join.'} />
                <Radio {...register('appAccess')} value="none" label="No app access" helper="Kept on the staff list only. You can give app login later." />
              </RadioGroup>
            )}
            <Select
              {...register('role')}
              label="Access role"
              options={[{ value: '', label: defaultRole ? `Default for this designation (${defaultRole})` : 'Default for the designation' }, ...(data?.roles ?? []).map((r) => ({ value: r, label: ACCESS_ROLE_LABELS[r] }))]}
              helper="Only change this when this person needs different access from others with the same designation."
              error={errors.role?.message}
            />
            <div className={styles.pair}>
              <TextField
                {...register('pan')}
                label="PAN"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={10}
                helper={staff?.identity.hasPan ? `Saved as ${staff.identity.panMasked}. Leave blank to keep it.` : undefined}
                error={errors.pan?.message}
              />
              <TextField
                {...register('aadhaarLast4')}
                label="Aadhaar, last 4 digits"
                autoComplete="off"
                inputMode="numeric"
                maxLength={4}
                helper={staff?.identity.hasAadhaar ? `Saved as ${staff.identity.aadhaarMasked}. Leave blank to keep it.` : 'Only the last 4 digits are kept.'}
                error={errors.aadhaarLast4?.message}
              />
            </div>
            {(pan || aadhaar || staff?.identity.consent) && (
              <Checkbox {...register('consent')} label="The person agreed to us keeping these details for school records" error={errors.consent?.message} />
            )}
          </section>
        </Form>
      </QueryState>
    </Drawer>
  );
}

function toInput(v: FormValues, inviteBlocked: boolean, useExistingPerson: boolean): StaffInput {
  const limit = v.weeklyPeriodLimit.trim();
  return {
    name: v.name,
    mobile: v.mobile,
    sharedNumber: v.sharedNumber,
    email: v.email,
    gender: v.gender,
    dob: v.dob,
    address: v.address,
    departmentId: v.departmentId,
    secondDepartmentId: v.secondDepartmentId || undefined,
    designationId: v.designationId,
    employmentType: v.employmentType as EmploymentType,
    joiningDate: v.joiningDate,
    employeeCode: v.employeeCode.trim() || undefined,
    qualifications: v.qualifications,
    weeklyPeriodLimit: limit ? Number(limit) : null,
    subjectIds: v.subjectIds,
    pan: v.pan.trim() || undefined,
    aadhaarLast4: v.aadhaarLast4.trim() || undefined,
    consent: v.consent,
    appAccess: inviteBlocked ? 'none' : v.appAccess,
    role: v.role || undefined,
    useExistingPerson: useExistingPerson || undefined,
  };
}
