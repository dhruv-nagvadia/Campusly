import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { EditStudentRequest, StudentDto } from '@/api/dto/students';
import { useEditStudentMutation } from '@/api/endpoints/students';
import { Alert, Button, Drawer, FileField, Form, Select, Switch, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { MEDIUMS } from '@/domain/school';
import {
  APAAR_STATUS_LABELS,
  APAAR_STATUSES,
  BLOOD_GROUPS,
  CATEGORIES,
  CWSN_TYPES,
  digitsOnly,
  MOTHER_TONGUES,
  RELIGIONS,
  STUDENT_GENDER_LABELS,
  STUDENT_PHOTO_ACCEPT,
  type ApaarStatus,
  type ConsentPurpose,
} from '@/domain/students';
import { formatDate } from '@/lib/format';
import { editStudentSchema } from '@/lib/validationStudents';
import { focusFirstError, orUndefined, photoFileOk, serverFields, zodErrors, type FormErrors } from '../forms';
import { AddressFields, addressBody, addressFormOf, type AddressForm } from './AddressFields';
import styles from '../students.module.css';

const FORM_ID = 'student-edit-form';
const NOT_GIVEN = { value: '', label: 'Not given' };
const FIELD_PURPOSE: Record<string, ConsentPurpose> = { category: 'category', religion: 'religion', aadhaar: 'aadhaar', apaarId: 'apaar' };

interface EditStudentDrawerProps {
  schoolId: string;
  student: StudentDto;
  onClose: () => void;
  /** The server said a field needs consent: close this and open Record consent for these purposes */
  onNeedConsent: (purposes: ConsentPurpose[]) => void;
}

/** Flow 9, screen 3 (Edit): everything except the name, date of birth, gender and admission number, which are locked. */
export function EditStudentDrawer({ schoolId, student, onClose, onNeedConsent }: EditStudentDrawerProps) {
  const toast = useToast();
  const [save, { isLoading }] = useEditStudentMutation();
  const [bloodGroup, setBloodGroup] = useState(student.bloodGroup ?? '');
  const [category, setCategory] = useState(student.category ?? '');
  const [religion, setReligion] = useState(student.religion ?? '');
  const [motherTongue, setMotherTongue] = useState(student.motherTongue ?? '');
  const [nationality, setNationality] = useState(student.nationality);
  const [medium, setMedium] = useState(student.medium);
  const [cwsn, setCwsn] = useState(student.cwsn ?? '');
  const [bpl, setBpl] = useState(student.bpl);
  const [rte, setRte] = useState(student.rte);
  const [aadhaar, setAadhaar] = useState('');
  const [pen, setPen] = useState(student.pen ?? '');
  const [apaarId, setApaarId] = useState(student.apaarId ?? '');
  const [apaarStatus, setApaarStatus] = useState<ApaarStatus>(student.apaarStatus);
  const [previousSchool, setPreviousSchool] = useState(student.previousSchool ?? '');
  const [joinedOn, setJoinedOn] = useState(student.joinedOn);
  const [medicalAlert, setMedicalAlert] = useState(student.medicalAlert ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [current, setCurrent] = useState<AddressForm>(addressFormOf(student.currentAddress));
  const [same, setSame] = useState(student.permanentAddress === null);
  const [permanent, setPermanent] = useState<AddressForm>(addressFormOf(student.permanentAddress ?? student.currentAddress));
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [needs, setNeeds] = useState<ConsentPurpose[]>([]);

  const onPhoto = (file: File | null) => {
    const problem = file ? photoFileOk(file.name, file.size) : null;
    setErrors((e) => ({ ...e, photoName: problem ?? '' }));
    setPhoto(problem ? null : file);
  };

  const onSubmit = async () => {
    setFormError(null);
    setNeeds([]);
    const body: EditStudentRequest = {
      photoName: photo?.name ?? student.photoName ?? undefined,
      bloodGroup: orUndefined(bloodGroup),
      category: orUndefined(category),
      religion: orUndefined(religion),
      motherTongue: orUndefined(motherTongue),
      nationality: orUndefined(nationality),
      medium,
      cwsn: orUndefined(cwsn),
      bpl,
      rte,
      aadhaar: orUndefined(digitsOnly(aadhaar)),
      pen: orUndefined(pen),
      apaarId: orUndefined(digitsOnly(apaarId)),
      apaarStatus: student.apaarId || digitsOnly(apaarId) ? undefined : apaarStatus,
      previousSchool: orUndefined(previousSchool),
      joinedOn,
      medicalAlert: orUndefined(medicalAlert),
      currentAddress: addressBody(current),
      permanentAddress: same ? null : addressBody(permanent),
    };
    const parsed = editStudentSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await save({ schoolId, studentId: student.id, body }).unwrap();
      toast(`${student.name} saved`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (errorCode(e) === 'CONSENT_NEEDED' && fields) {
        setNeeds(Object.keys(fields).flatMap((k) => (FIELD_PURPOSE[k] ? [FIELD_PURPOSE[k]] : [])));
      }
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      size="lg"
      title="Edit student"
      subtitle={`${student.name} · ${student.admissionNo}`}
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
      <Form
        id={FORM_ID}
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {needs.length > 0 && (
            <Alert
              tone="warning"
              title="Consent needed"
              action={
                <Button size="sm" variant="secondary" onClick={() => onNeedConsent(needs)}>
                  Record consent
                </Button>
              }
            >
              Consent needed before saving this field. Record the parent consent, then save again.
            </Alert>
          )}

          <h3 className={styles.formTitle}>Locked fields</h3>
          <div className={styles.pair}>
            <TextField label="Name" value={student.name} disabled readOnly helper="Changes need a correction request" />
            <TextField label="Date of birth" value={formatDate(student.dob)} disabled readOnly helper="Changes need a correction request" />
            <TextField label="Gender" value={STUDENT_GENDER_LABELS[student.gender]} disabled readOnly helper="Changes need a correction request" />
            <TextField label="Admission number" value={student.admissionNo} disabled readOnly helper="Never changes" />
          </div>

          <h3 className={styles.formTitle}>Student</h3>
          <div className={styles.pair}>
            <Select label="Blood group" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} error={errors.bloodGroup} options={[NOT_GIVEN, ...BLOOD_GROUPS.map((b) => ({ value: b, label: b }))]} />
            <Select label="Mother tongue" value={motherTongue} onChange={(e) => setMotherTongue(e.target.value)} error={errors.motherTongue} options={[NOT_GIVEN, ...MOTHER_TONGUES.map((m) => ({ value: m, label: m }))]} />
            <TextField label="Nationality" value={nationality} onChange={(e) => setNationality(e.target.value)} error={errors.nationality} />
            <Select label="Medium" value={medium} onChange={(e) => setMedium(e.target.value)} error={errors.medium} options={MEDIUMS.map((m) => ({ value: m, label: m }))} />
            <TextField label="Date of joining" type="date" max={istDay(Date.now())} value={joinedOn} onChange={(e) => setJoinedOn(e.target.value)} error={errors.joinedOn} />
            <TextField label="Previous school" value={previousSchool} onChange={(e) => setPreviousSchool(e.target.value)} error={errors.previousSchool} />
          </div>
          <FileField
            label="Photo"
            accept={STUDENT_PHOTO_ACCEPT}
            file={photo ? { name: photo.name, size: photo.size } : student.photoName ? { name: student.photoName } : null}
            onFile={onPhoto}
            error={errors.photoName}
            helper="JPG or PNG, up to 2 MB."
          />

          <h3 className={styles.formTitle}>Government and welfare</h3>
          <div className={styles.pair}>
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              error={errors.category}
              options={[NOT_GIVEN, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
              helper="Needs the consent of a parent"
            />
            <Select
              label="Religion"
              value={religion}
              onChange={(e) => setReligion(e.target.value)}
              error={errors.religion}
              options={[NOT_GIVEN, ...RELIGIONS.map((c) => ({ value: c, label: c }))]}
              helper="Needs the consent of a parent"
            />
            <Select label="Child with special needs (type)" value={cwsn} onChange={(e) => setCwsn(e.target.value)} error={errors.cwsn} options={[{ value: '', label: 'Not applicable' }, ...CWSN_TYPES.map((c) => ({ value: c, label: c }))]} />
            <TextField label="UDISE+ PEN" inputMode="numeric" maxLength={11} value={pen} onChange={(e) => setPen(digitsOnly(e.target.value))} error={errors.pen} />
            <TextField
              label="Aadhaar number"
              inputMode="numeric"
              maxLength={14}
              value={aadhaar}
              onChange={(e) => setAadhaar(e.target.value)}
              error={errors.aadhaar}
              placeholder={student.aadhaarMasked || undefined}
              helper={student.aadhaarMasked ? `Stored: ${student.aadhaarMasked}. Leave empty to keep it. Needs consent.` : 'Only the last 4 digits are kept. Needs consent.'}
            />
            <TextField label="APAAR ID" inputMode="numeric" maxLength={14} value={apaarId} onChange={(e) => setApaarId(e.target.value)} error={errors.apaarId} helper="Needs the consent of a parent" />
            {!student.apaarId && !digitsOnly(apaarId) && (
              <Select
                label="APAAR status"
                value={apaarStatus}
                onChange={(e) => setApaarStatus(e.target.value as ApaarStatus)}
                error={errors.apaarStatus}
                options={APAAR_STATUSES.filter((s) => s !== 'generated').map((s) => ({ value: s, label: APAAR_STATUS_LABELS[s] }))}
              />
            )}
          </div>
          <div className={styles.switches}>
            <Switch label="Below poverty line (BPL)" checked={bpl} onChange={(e) => setBpl(e.target.checked)} />
            <Switch label="Admitted under RTE" checked={rte} onChange={(e) => setRte(e.target.checked)} />
          </div>
          <TextField label="Medical alert" value={medicalAlert} onChange={(e) => setMedicalAlert(e.target.value)} error={errors.medicalAlert} maxLength={100} helper="Shown to teachers" />

          <h3 className={styles.formTitle}>Address</h3>
          <AddressFields name="currentAddress" value={current} onChange={setCurrent} errors={errors} />
          <Switch label="Permanent address is the same as the current address" checked={same} onChange={(e) => setSame(e.target.checked)} />
          {!same && <AddressFields name="permanentAddress" value={permanent} onChange={setPermanent} errors={errors} />}
        </div>
      </Form>
    </Drawer>
  );
}
