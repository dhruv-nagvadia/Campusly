import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { AddStudentRequest, StudentCheckDto } from '@/api/dto/students';
import { useAddStudentMutation, useGetStudentOptionsQuery, useLazyCheckStudentQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, FileField, Form, PageHeader, Select, Switch, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { MEDIUMS } from '@/domain/school';
import {
  BLOOD_GROUPS,
  CATEGORIES,
  CONSENT_METHOD_LABELS,
  CWSN_TYPES,
  MAX_GUARDIANS,
  MOTHER_TONGUES,
  RELIGIONS,
  STUDENT_GENDER_LABELS,
  STUDENT_GENDERS,
  STUDENT_PHOTO_ACCEPT,
  dateInWords,
  digitsOnly,
  type StudentGender,
} from '@/domain/students';
import { addStudentSchema, realDate } from '@/lib/validationStudents';
import { focusFirstError, orUndefined, photoFileOk, serverFields, zodErrors, type FormErrors } from '../forms';
import { AddressFields, addressBody, emptyAddress, type AddressForm } from '../parts/AddressFields';
import { emptyGuardian, GuardianFields, guardianBody, type GuardianForm } from '../parts/GuardianFields';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../students.module.css';

const CONSENT_NEEDED = 'Consent needed before saving this field';

interface StudentForm {
  firstName: string;
  middleName: string;
  lastName: string;
  gender: StudentGender | '';
  dob: string;
  bloodGroup: string;
  motherTongue: string;
  nationality: string;
  classId: string;
  divisionId: string;
  medium: string;
  joinedOn: string;
  admissionNo: string;
  previousSchool: string;
  category: string;
  religion: string;
  cwsn: string;
  bpl: boolean;
  rte: boolean;
  medicalAlert: string;
  aadhaar: string;
  pen: string;
  apaarId: string;
}

const NOT_GIVEN = { value: '', label: 'Not given' };

/** Flow 9, screen 2: add one student with the family, class and consent on one page. */
export function AddStudentPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const navigate = useNavigate();
  const toast = useToast();
  const options = useGetStudentOptionsQuery(schoolId);
  const [add, { isLoading: saving }] = useAddStudentMutation();
  const [runCheck] = useLazyCheckStudentQuery();
  const today = istDay(Date.now());

  const [form, setForm] = useState<StudentForm>({
    firstName: '',
    middleName: '',
    lastName: '',
    gender: '',
    dob: '',
    bloodGroup: '',
    motherTongue: '',
    nationality: 'Indian',
    classId: '',
    divisionId: '',
    medium: '',
    joinedOn: today,
    admissionNo: '',
    previousSchool: '',
    category: '',
    religion: '',
    cwsn: '',
    bpl: false,
    rte: false,
    medicalAlert: '',
    aadhaar: '',
    pen: '',
    apaarId: '',
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [guardians, setGuardians] = useState<GuardianForm[]>([emptyGuardian(true)]);
  const [current, setCurrent] = useState<AddressForm>(emptyAddress());
  const [sameAddress, setSameAddress] = useState(true);
  const [permanent, setPermanent] = useState<AddressForm>(emptyAddress());
  const [consentMethod, setConsentMethod] = useState('signed_form');
  const [consentDate, setConsentDate] = useState(today);
  const [consentScan, setConsentScan] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [check, setCheck] = useState<StudentCheckDto | null>(null);
  const [dupSeen, setDupSeen] = useState<{ name: string; admissionNo: string } | null>(null);

  const set = <K extends keyof StudentForm>(key: K) => (v: StudentForm[K]) => setForm((f) => ({ ...f, [key]: v }));
  const data = options.data;
  const locked = !data || !!data.readOnlyReason;
  const selectedClass = data?.classes.find((c) => c.id === form.classId);
  const division = selectedClass?.divisions.find((d) => d.id === form.divisionId);
  const divisionFull = division && division.seatsLeft <= 0 ? `${division.label} is full (${division.capacity})` : null;
  const firstMobile = guardians[0]?.mobile ?? '';

  const needsConsent = !!(form.category || form.religion || digitsOnly(form.aadhaar) || digitsOnly(form.apaarId));
  const consentReady = !needsConsent || (consentMethod === 'signed_form' && !!consentScan && realDate(consentDate));
  const consentHelper = needsConsent && !consentReady ? CONSENT_NEEDED : undefined;

  // Ask the server while the person types: is this mobile a family already, is the child already here, is the age far from the class.
  const checkKey = [firstMobile, form.firstName, form.lastName, form.dob, form.classId].join('|');
  useEffect(() => {
    if (locked) return;
    const mobile = digitsOnly(firstMobile);
    const sibling = /^[6-9]\d{9}$/.test(mobile);
    const child = form.firstName.trim() && form.lastName.trim() && realDate(form.dob);
    if (!sibling && !child) {
      setCheck(null);
      setDupSeen(null);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      runCheck({
        schoolId,
        mobile: sibling ? mobile : undefined,
        firstName: child ? form.firstName.trim() : undefined,
        lastName: child ? form.lastName.trim() : undefined,
        dob: child ? form.dob : undefined,
        classId: child ? form.classId || undefined : undefined,
      })
        .unwrap()
        .then((r) => {
          if (!live) return;
          setCheck(r);
          setDupSeen(r.duplicate ? { name: r.duplicate.name, admissionNo: r.duplicate.admissionNo } : null);
        })
        .catch(() => undefined);
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // checkKey holds every input of the check
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkKey, locked, schoolId]);

  const chooseClass = (classId: string) => {
    const cls = data?.classes.find((c) => c.id === classId);
    setForm((f) => ({ ...f, classId, divisionId: '', medium: cls && (MEDIUMS as readonly string[]).includes(cls.medium) ? cls.medium : f.medium }));
  };

  const updateGuardian = (index: number, next: GuardianForm) => {
    setGuardians((list) =>
      list.map((g, i) => {
        if (i === index) return next;
        // Ticking Primary contact clears the tick on the others
        return next.primary && !list[index]?.primary ? { ...g, primary: false } : g;
      }),
    );
  };

  const words = realDate(form.dob) ? dateInWords(form.dob) : '';

  const onPhoto = (file: File | null) => {
    const problem = file ? photoFileOk(file.name, file.size) : null;
    setErrors((e) => ({ ...e, photoName: problem ?? '' }));
    setPhoto(problem ? null : file);
  };

  const buildBody = (confirmDuplicate: boolean): AddStudentRequest => ({
    firstName: form.firstName.trim(),
    middleName: orUndefined(form.middleName),
    lastName: form.lastName.trim(),
    gender: form.gender as StudentGender,
    dob: form.dob,
    bloodGroup: orUndefined(form.bloodGroup),
    motherTongue: orUndefined(form.motherTongue),
    nationality: orUndefined(form.nationality),
    photoName: photo?.name,
    classId: form.classId,
    divisionId: form.divisionId || null,
    medium: form.medium,
    joinedOn: form.joinedOn,
    admissionNo: orUndefined(form.admissionNo),
    previousSchool: orUndefined(form.previousSchool),
    category: orUndefined(form.category),
    religion: orUndefined(form.religion),
    cwsn: orUndefined(form.cwsn),
    bpl: form.bpl,
    rte: form.rte,
    medicalAlert: orUndefined(form.medicalAlert),
    aadhaar: orUndefined(digitsOnly(form.aadhaar)),
    pen: orUndefined(form.pen),
    apaarId: orUndefined(digitsOnly(form.apaarId)),
    guardians: guardians.map(guardianBody),
    currentAddress: addressBody(current),
    permanentAddress: sameAddress ? null : addressBody(permanent),
    consent: needsConsent ? { method: consentMethod === 'app' ? 'app' : 'signed_form', date: consentDate, scanName: consentScan?.name } : null,
    confirmDuplicate,
  });

  const onSubmit = async () => {
    setFormError(null);
    const body = buildBody(dupSeen !== null);
    const parsed = addStudentSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (divisionFull) next.divisionId = divisionFull;
    if (needsConsent && !consentScan && !next['consent.scanName']) next['consent.scanName'] = 'Attach the scan of the signed form';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const result = await add({ schoolId, body }).unwrap();
      toast(`${result.name} added as ${result.admissionNo}${result.linkedToFamily ? `. Linked to the existing family as a sibling (${result.familyName})` : ''}`);
      navigate(`/schools/${schoolId}/students/${result.id}`);
    } catch (e) {
      if (errorCode(e) === 'POSSIBLE_DUPLICATE' && isApiError(e)) {
        const d = e.data.details as { name?: string; admissionNo?: string } | undefined;
        setDupSeen({ name: d?.name ?? 'a student', admissionNo: d?.admissionNo ?? '' });
        return;
      }
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const guardianLimit = guardians.length >= MAX_GUARDIANS;
  const err = (key: string) => errors[key] || undefined;
  const classOptions = useMemo(() => (data?.classes ?? []).map((c) => ({ value: c.id, label: c.label })), [data]);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Add student"
        subtitle={data ? `${data.year ? `${data.year.name} · ` : ''}Family, class and consent on one page` : undefined}
        breadcrumb={[...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []), { label: 'Students', to: `/schools/${schoolId}/students` }, { label: 'Add student' }]}
      />
      <QueryState loading={options.isLoading} error={options.error} retry={() => void options.refetch()} lines={10}>
        {data && (
          <Form
            className={styles.formWide}
            onSubmit={(e) => {
              e.preventDefault();
              void onSubmit();
            }}
          >
            <div className={styles.stack}>
              {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
              {formError && <Alert tone="danger">{formError}</Alert>}
              {Object.values(errors).some(Boolean) && <Alert tone="danger">Some fields need your attention. They are marked below.</Alert>}

              <Card title="Student">
                <div className={styles.stack}>
                  <div className={styles.triple}>
                    <TextField label="First name" required value={form.firstName} onChange={(e) => set('firstName')(e.target.value)} error={err('firstName')} disabled={locked} autoComplete="off" />
                    <TextField label="Middle name" value={form.middleName} onChange={(e) => set('middleName')(e.target.value)} error={err('middleName')} disabled={locked} autoComplete="off" />
                    <TextField label="Surname" required value={form.lastName} onChange={(e) => set('lastName')(e.target.value)} error={err('lastName')} disabled={locked} autoComplete="off" />
                  </div>
                  <div className={styles.triple}>
                    <Select
                      label="Gender"
                      required
                      value={form.gender}
                      onChange={(e) => set('gender')(e.target.value as StudentGender)}
                      error={err('gender')}
                      disabled={locked}
                      placeholder="Choose gender"
                      options={STUDENT_GENDERS.map((g) => ({ value: g, label: STUDENT_GENDER_LABELS[g] }))}
                    />
                    <TextField
                      label="Date of birth"
                      type="date"
                      required
                      max={today}
                      value={form.dob}
                      onChange={(e) => set('dob')(e.target.value)}
                      error={err('dob')}
                      helper={words || undefined}
                      disabled={locked}
                    />
                    <Select
                      label="Blood group"
                      value={form.bloodGroup}
                      onChange={(e) => set('bloodGroup')(e.target.value)}
                      error={err('bloodGroup')}
                      disabled={locked}
                      options={[NOT_GIVEN, ...BLOOD_GROUPS.map((b) => ({ value: b, label: b }))]}
                    />
                  </div>
                  <div className={styles.pair}>
                    <Select
                      label="Mother tongue"
                      value={form.motherTongue}
                      onChange={(e) => set('motherTongue')(e.target.value)}
                      error={err('motherTongue')}
                      disabled={locked}
                      options={[NOT_GIVEN, ...MOTHER_TONGUES.map((m) => ({ value: m, label: m }))]}
                    />
                    <TextField label="Nationality" value={form.nationality} onChange={(e) => set('nationality')(e.target.value)} error={err('nationality')} disabled={locked} />
                  </div>
                  <FileField
                    label="Photo"
                    accept={STUDENT_PHOTO_ACCEPT}
                    file={photo ? { name: photo.name, size: photo.size } : null}
                    onFile={onPhoto}
                    error={err('photoName')}
                    helper="JPG or PNG, up to 2 MB. You can add it later."
                    disabled={locked}
                  />
                </div>
              </Card>

              <Card title="Class">
                <div className={styles.stack}>
                  {check?.ageWarning && <Alert tone="warning">{check.ageWarning}</Alert>}
                  <div className={styles.triple}>
                    <TextField label="Academic year" value={data.year?.name ?? ''} disabled helper="Always the current year" readOnly />
                    <Select
                      label="Class"
                      required
                      value={form.classId}
                      onChange={(e) => chooseClass(e.target.value)}
                      error={err('classId')}
                      disabled={locked}
                      placeholder="Choose a class"
                      options={classOptions}
                    />
                    <Select
                      label="Division"
                      value={form.divisionId}
                      onChange={(e) => set('divisionId')(e.target.value)}
                      error={err('divisionId') ?? divisionFull ?? undefined}
                      disabled={locked || !form.classId}
                      helper={form.classId ? undefined : 'Choose a class first'}
                      options={[
                        { value: '', label: 'Assign later' },
                        ...(selectedClass?.divisions ?? []).map((d) => ({ value: d.id, label: d.seatsLeft > 0 ? `${d.label} (${d.seatsLeft} seats left)` : `${d.label} (full)` })),
                      ]}
                    />
                    <Select
                      label="Medium"
                      required
                      value={form.medium}
                      onChange={(e) => set('medium')(e.target.value)}
                      error={err('medium')}
                      disabled={locked}
                      placeholder="Choose a medium"
                      options={MEDIUMS.map((m) => ({ value: m, label: m }))}
                    />
                    <TextField label="Date of joining" type="date" required max={today} value={form.joinedOn} onChange={(e) => set('joinedOn')(e.target.value)} error={err('joinedOn')} disabled={locked} />
                    <TextField
                      label="Admission number"
                      value={form.admissionNo}
                      onChange={(e) => set('admissionNo')(e.target.value)}
                      error={err('admissionNo')}
                      placeholder={data.nextAdmissionNo}
                      helper={`Leave empty to use ${data.nextAdmissionNo}, or type an old number. It never changes after saving.`}
                      disabled={locked}
                    />
                  </div>
                  <TextField label="Previous school" value={form.previousSchool} onChange={(e) => set('previousSchool')(e.target.value)} error={err('previousSchool')} disabled={locked} />
                </div>
              </Card>

              <Card title="Government and welfare">
                <div className={styles.stack}>
                  <div className={styles.triple}>
                    <Select
                      label="Category"
                      value={form.category}
                      onChange={(e) => set('category')(e.target.value)}
                      error={err('category')}
                      helper={form.category ? consentHelper : undefined}
                      disabled={locked}
                      options={[NOT_GIVEN, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
                    />
                    <Select
                      label="Religion"
                      value={form.religion}
                      onChange={(e) => set('religion')(e.target.value)}
                      error={err('religion')}
                      helper={form.religion ? consentHelper : undefined}
                      disabled={locked}
                      options={[NOT_GIVEN, ...RELIGIONS.map((c) => ({ value: c, label: c }))]}
                    />
                    <Select
                      label="Child with special needs (type)"
                      value={form.cwsn}
                      onChange={(e) => set('cwsn')(e.target.value)}
                      error={err('cwsn')}
                      disabled={locked}
                      options={[{ value: '', label: 'Not applicable' }, ...CWSN_TYPES.map((c) => ({ value: c, label: c }))]}
                    />
                  </div>
                  <div className={styles.switches}>
                    <Switch label="Below poverty line (BPL)" checked={form.bpl} onChange={(e) => set('bpl')(e.target.checked)} disabled={locked} />
                    <Switch label="Admitted under RTE" checked={form.rte} onChange={(e) => set('rte')(e.target.checked)} disabled={locked} />
                  </div>
                  <TextField
                    label="Medical alert"
                    value={form.medicalAlert}
                    onChange={(e) => set('medicalAlert')(e.target.value)}
                    error={err('medicalAlert')}
                    maxLength={100}
                    helper="Shown to teachers, for example Peanut allergy"
                    disabled={locked}
                  />
                  <div className={styles.triple}>
                    <TextField
                      label="Aadhaar number"
                      inputMode="numeric"
                      maxLength={14}
                      value={form.aadhaar}
                      onChange={(e) => set('aadhaar')(e.target.value)}
                      error={err('aadhaar')}
                      helper={digitsOnly(form.aadhaar) ? consentHelper : 'Only the last 4 digits are kept'}
                      disabled={locked}
                    />
                    <TextField label="UDISE+ PEN" inputMode="numeric" maxLength={11} value={form.pen} onChange={(e) => set('pen')(digitsOnly(e.target.value))} error={err('pen')} disabled={locked} />
                    <TextField
                      label="APAAR ID"
                      inputMode="numeric"
                      maxLength={14}
                      value={form.apaarId}
                      onChange={(e) => set('apaarId')(e.target.value)}
                      error={err('apaarId')}
                      helper={digitsOnly(form.apaarId) ? consentHelper : undefined}
                      disabled={locked}
                    />
                  </div>
                  {needsConsent && (
                    <div className={styles.guardianBlock}>
                      <strong>Parent consent</strong>
                      <p className={styles.muted}>Aadhaar, category, religion and APAAR ID are stored only with the consent of a parent. Record it here and attach the scan.</p>
                      <div className={styles.triple}>
                        <Select
                          label="Method"
                          required
                          value={consentMethod}
                          onChange={(e) => setConsentMethod(e.target.value)}
                          error={err('consent.method')}
                          disabled={locked}
                          helper="The Parent app is not live yet."
                          options={[
                            { value: 'signed_form', label: CONSENT_METHOD_LABELS.signed_form },
                            { value: 'app', label: CONSENT_METHOD_LABELS.app, disabled: true },
                          ]}
                        />
                        <TextField label="Consent date" type="date" required max={today} value={consentDate} onChange={(e) => setConsentDate(e.target.value)} error={err('consent.date')} disabled={locked} />
                        <TextField label="Wording version" value={data.wordingVersion} disabled readOnly helper="Set by the Trust" />
                      </div>
                      <FileField
                        label="Scan of the signed form"
                        required
                        accept=".pdf,.jpg,.jpeg,.png"
                        file={consentScan ? { name: consentScan.name, size: consentScan.size } : null}
                        onFile={setConsentScan}
                        error={err('consent.scanName')}
                        disabled={locked}
                      />
                    </div>
                  )}
                </div>
              </Card>

              <Card title="Family">
                <div className={styles.stack}>
                  {check?.sibling && (
                    <Alert tone="info" title="Linked to the existing family as a sibling">
                      This mobile belongs to {check.sibling.guardianName || 'a guardian'} ({check.sibling.familyName}). Children already here: {check.sibling.children.map((c) => `${c.name} (${c.classLabel})`).join(', ')}. The guardian details stay as they are.
                    </Alert>
                  )}
                  {err('guardians') && <Alert tone="danger">{err('guardians')}</Alert>}
                  {guardians.map((g, i) => (
                    <div key={i} className={styles.guardianBlock}>
                      <div className={styles.itemHead}>
                        <strong>{i === 0 ? 'First guardian' : `Guardian ${i + 1}`}</strong>
                        {i > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            iconLeft={<Trash2 size={16} aria-hidden="true" />}
                            onClick={() => setGuardians((list) => list.filter((_, k) => k !== i).map((x, k) => (k === 0 && !list.some((y, m) => m !== i && y.primary) ? { ...x, primary: true } : x)))}
                            disabled={locked}
                            aria-label={`Remove guardian ${i + 1}`}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                      <GuardianFields
                        idPrefix={`add-guardian-${i}`}
                        name={`guardians.${i}`}
                        value={g}
                        onChange={(next) => updateGuardian(i, next)}
                        errors={errors}
                        disabled={locked}
                        primaryHelper={i === 0 ? 'The school contacts this person first' : undefined}
                      />
                    </div>
                  ))}
                  <div>
                    <Button
                      variant="secondary"
                      iconLeft={<Plus size={16} aria-hidden="true" />}
                      onClick={() => setGuardians((list) => [...list, emptyGuardian(false)])}
                      disabled={locked || guardianLimit}
                      title={guardianLimit ? `A student can have at most ${MAX_GUARDIANS} guardians.` : undefined}
                    >
                      Add another guardian
                    </Button>
                    {guardianLimit && <p className={styles.small}>A student can have at most {MAX_GUARDIANS} guardians.</p>}
                  </div>
                </div>
              </Card>

              <Card title="Address">
                <div className={styles.stack}>
                  <h3 className={styles.formTitle}>Current address</h3>
                  <AddressFields name="currentAddress" value={current} onChange={setCurrent} errors={errors} disabled={locked} />
                  <Switch label="Permanent address is the same as the current address" checked={sameAddress} onChange={(e) => setSameAddress(e.target.checked)} disabled={locked} />
                  {!sameAddress && (
                    <>
                      <h3 className={styles.formTitle}>Permanent address</h3>
                      <AddressFields name="permanentAddress" value={permanent} onChange={setPermanent} errors={errors} disabled={locked} />
                    </>
                  )}
                </div>
              </Card>

              {dupSeen && (
                <Alert tone="warning" title="Possible duplicate">
                  Possible duplicate: {dupSeen.name}, {dupSeen.admissionNo}. Save again to add anyway.
                </Alert>
              )}

              <div className={styles.stickyFooter}>
                <Button variant="secondary" onClick={() => navigate(`/schools/${schoolId}/students`)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving} disabled={locked} title={data.readOnlyReason ?? undefined}>
                  Save student
                </Button>
              </div>
              {data.readOnlyReason && (
                <p className={styles.small}>
                  <Link to={`/schools/${schoolId}/students`}>Back to students</Link>
                </p>
              )}
            </div>
          </Form>
        )}
      </QueryState>
    </div>
  );
}
