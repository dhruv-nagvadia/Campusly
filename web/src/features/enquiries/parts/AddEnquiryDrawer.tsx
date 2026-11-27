import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { EnquiryBoardDto } from '@/api/dto/enquiries';
import { useAddEnquiryMutation } from '@/api/endpoints/enquiries';
import { Alert, Button, Drawer, Form, PhoneField, Select, TextArea, TextField, useToast } from '@/components/ui';
import { resolverFor } from '@/features/schools/resolver';
import { ENQUIRY_SOURCES } from '@/domain/admissions';
import { addDaysIso } from '@/domain/academic';
import { DESK_CHANNELS, ENQUIRY_NOTE_MAX, FOLLOW_UP_PAST, NO_CLASSES_IN_YEAR } from '@/domain/enquiries';
import { STUDENT_GENDER_LABELS, STUDENT_GENDERS } from '@/domain/students';
import { applyFieldErrors } from '@/lib/forms';
import { addEnquirySchema } from '@/lib/validationEnquiries';
import styles from '../enquiries.module.css';

const FORM_ID = 'add-enquiry-form';

interface FormValues {
  firstName: string;
  lastName: string;
  gender: string;
  dob: string;
  classKey: string;
  parentName: string;
  mobile: string;
  channel: string;
  source: string;
  referredBy: string;
  note: string;
  nextFollowUp: string;
  ownerStaffId: string;
}

interface AddEnquiryDrawerProps {
  schoolId: string;
  board: EnquiryBoardDto;
  onClose: () => void;
}

const toRequest = (v: FormValues, canChooseOwner: boolean) => ({
  firstName: v.firstName,
  lastName: v.lastName,
  gender: v.gender,
  dob: v.dob,
  classKey: v.classKey,
  parentName: v.parentName,
  mobile: v.mobile,
  channel: v.channel,
  source: v.source,
  referredBy: v.source === 'Parent referral' ? v.referredBy : undefined,
  note: v.note,
  nextFollowUp: v.nextFollowUp,
  ownerStaffId: canChooseOwner ? v.ownerStaffId : undefined,
});

/** Flow 10, screen 2: add an enquiry at the desk in under a minute. */
export function AddEnquiryDrawer({ schoolId, board, onClose }: AddEnquiryDrawerProps) {
  const toast = useToast();
  const [add, { isLoading }] = useAddEnquiryMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ message: string; enquiryId: string } | null>(null);
  const tomorrow = addDaysIso(board.today, 1);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>(
      (v) => addEnquirySchema.safeParse(toRequest(v, board.canChooseOwner)),
      (v): Record<string, string> => (v.nextFollowUp && v.nextFollowUp < board.today ? { nextFollowUp: FOLLOW_UP_PAST } : {}),
    ),
    defaultValues: {
      firstName: '',
      lastName: '',
      gender: '',
      dob: '',
      classKey: '',
      parentName: '',
      mobile: '',
      channel: 'Walk-in',
      source: 'Walk-in',
      referredBy: '',
      note: '',
      nextFollowUp: tomorrow,
      ownerStaffId: board.selfStaffId ?? board.options.owners[0]?.staffId ?? '',
    },
  });
  const source = watch('source');

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setDuplicate(null);
    try {
      const result = await add({ schoolId, body: toRequest(values, board.canChooseOwner) }).unwrap();
      toast(result.message);
      onClose();
    } catch (e) {
      if (errorCode(e) === 'DUPLICATE_ENQUIRY' && isApiError(e)) {
        setDuplicate({ message: e.data.message, enquiryId: String(e.data.details?.enquiryId ?? '') });
        return;
      }
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  const ownerName = board.options.owners.find((o) => o.staffId === board.selfStaffId)?.name;

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      size="lg"
      title="Add enquiry"
      subtitle={board.schoolName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Save enquiry
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {duplicate && (
          <Alert
            tone="warning"
            action={
              duplicate.enquiryId ? (
                <Link to={`/schools/${schoolId}/admissions/enquiries/${duplicate.enquiryId}`} onClick={onClose}>
                  Open the enquiry
                </Link>
              ) : undefined
            }
          >
            {duplicate.message}
          </Alert>
        )}
        {board.options.classes.length === 0 && board.year && <Alert tone="info">{NO_CLASSES_IN_YEAR(board.year.name)} You can still save the enquiry without a class.</Alert>}

        <section className={styles.formSection} aria-labelledby="ae-child">
          <h3 id="ae-child" className={styles.formTitle}>
            Child
          </h3>
          <div className={styles.pair}>
            <TextField {...register('firstName')} label="First name" required autoComplete="off" error={errors.firstName?.message} />
            <TextField {...register('lastName')} label="Surname" required autoComplete="off" error={errors.lastName?.message} />
          </div>
          <div className={styles.pair}>
            <Select {...register('gender')} label="Gender" placeholder="Choose" options={STUDENT_GENDERS.map((g) => ({ value: g, label: STUDENT_GENDER_LABELS[g] }))} error={errors.gender?.message} />
            <TextField {...register('dob')} label="Date of birth" type="date" max={board.today} error={errors.dob?.message} />
          </div>
          <Select
            {...register('classKey')}
            label="Class wanted"
            placeholder="Choose a class"
            options={board.options.classes.map((c) => ({ value: c.key, label: c.label }))}
            error={errors.classKey?.message}
          />
        </section>

        <section className={styles.formSection} aria-labelledby="ae-parent">
          <h3 id="ae-parent" className={styles.formTitle}>
            Parent
          </h3>
          <TextField {...register('parentName')} label="Parent name" required autoComplete="off" error={errors.parentName?.message} />
          <PhoneField {...register('mobile')} label="Mobile number" required error={errors.mobile?.message} />
        </section>

        <section className={styles.formSection} aria-labelledby="ae-how">
          <h3 id="ae-how" className={styles.formTitle}>
            How they came
          </h3>
          <div className={styles.pair}>
            <Select {...register('channel')} label="Channel" options={DESK_CHANNELS.map((c) => ({ value: c, label: c }))} error={errors.channel?.message} />
            <Select {...register('source')} label="Source" options={ENQUIRY_SOURCES.map((s) => ({ value: s, label: s }))} error={errors.source?.message} />
          </div>
          {source === 'Parent referral' && <TextField {...register('referredBy')} label="Referred by" required autoComplete="off" helper="The name of the parent or student who told them about us." error={errors.referredBy?.message} />}
          <TextArea {...register('note')} label="Note" maxLength={ENQUIRY_NOTE_MAX} rows={3} error={errors.note?.message} />
        </section>

        <section className={styles.formSection} aria-labelledby="ae-next">
          <h3 id="ae-next" className={styles.formTitle}>
            Follow-up
          </h3>
          <div className={styles.pair}>
            <TextField {...register('nextFollowUp')} label="Next follow-up" type="date" required min={board.today} error={errors.nextFollowUp?.message} />
            {board.canChooseOwner ? (
              <Select {...register('ownerStaffId')} label="Owner" options={board.options.owners.map((o) => ({ value: o.staffId, label: `${o.name} (${o.roleLabel})` }))} error={errors.ownerStaffId?.message} />
            ) : (
              <TextField
                label="Owner"
                value={ownerName ? `${ownerName} (me)` : 'Me'}
                readOnly
                disabled
                helper="Enquiries you add are yours. A counsellor or the Principal can reassign them."
              />
            )}
          </div>
        </section>
      </Form>
    </Drawer>
  );
}
