import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { AllocationDto, AllocDivisionDto, AllocSubjectDto, SeatDto } from '@/api/dto/timetable';
import { errorMessage } from '@/api/dto/common';
import { useSetClassTeacherMutation, useSetSubjectTeacherMutation } from '@/api/endpoints/timetable';
import { Alert, Button, Drawer, Form, Select, TextField, useToast } from '@/components/ui';
import { CHANGE_REASON_MAX, CHANGE_REASON_MIN } from '@/domain/timetable';
import { applyFieldErrors } from '@/lib/forms';
import { formatDate } from '@/lib/format';
import styles from '../timetable.module.css';

const FORM_ID = 'seat-form';

export type SeatTarget =
  | { kind: 'subject'; division: AllocDivisionDto; subject: AllocSubjectDto; seat: SeatDto }
  | { kind: 'class'; division: AllocDivisionDto; role: 'class' | 'co'; seat: SeatDto };

interface FormValues {
  staffId: string;
  effective: string;
  reason: string;
}

interface Props {
  schoolId: string;
  data: AllocationDto;
  target: SeatTarget;
  onClose: () => void;
}

const PART_TEXT = { whole: '', theory: 'Theory of ', practical: 'Practical of ' } as const;

/**
 * Flow 7, screen 3: Give a subject (or a part of it) or the class teacher seat to a teacher.
 * Teachers who can teach the subject come first; one who would pass the weekly limit cannot be chosen.
 * In a running year the change starts on a date and replacing someone needs a reason.
 */
export function ChangeSeatDrawer({ schoolId, data, target, onClose }: Props) {
  const toast = useToast();
  const [setSubject, subjectState] = useSetSubjectTeacherMutation();
  const [setClass, classState] = useSetClassTeacherMutation();
  const busy = subjectState.isLoading || classState.isLoading;
  const [formError, setFormError] = useState<string | null>(null);
  const running = data.changeStarts !== null;
  const current = target.seat.staff;
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: { staffId: current?.id ?? '', effective: data.changeStarts ?? '', reason: '' } });
  const chosen = watch('staffId');
  const replacing = running && !!current && chosen !== current.id;
  const chosenTeacher = data.teachers.find((t) => t.id === chosen);
  /** A person who is already class teacher of another division needs a confirmation (the server asks too). */
  const alsoClassTeacherOf = target.kind === 'class' && target.role === 'class' && chosenTeacher ? chosenTeacher.classTeacherOf.filter((l) => l !== target.division.label) : [];

  const isSubject = target.kind === 'subject';
  const periods = isSubject ? (target.seat.part === 'whole' ? target.subject.periods : target.seat.periods) : 0;
  const title = isSubject ? `${PART_TEXT[target.seat.part]}${target.subject.name}` : target.role === 'class' ? 'Class teacher' : 'Co-class teacher';

  const options = (() => {
    const list = data.teachers.map((t) => {
      const can = isSubject ? t.subjectIds.includes(target.subject.subjectId) : true;
      const free = t.id === current?.id ? t.limit - t.load + periods : t.limit - t.load;
      const full = isSubject && free < periods;
      const busyClass = !isSubject && target.role === 'class' && t.classTeacherOf.length > 0 && !t.classTeacherOf.includes(target.division.label);
      return {
        value: t.id,
        can,
        text: `${t.name} · ${t.load}/${t.limit} periods${isSubject && !can ? ' · not marked for this subject' : ''}${full ? ' · full' : ''}${busyClass ? ` · class teacher of ${t.classTeacherOf.join(', ')}` : ''}`,
        disabled: full,
      };
    });
    const sorted = [...list.filter((o) => o.can), ...list.filter((o) => !o.can)];
    return [{ value: '', label: 'No teacher' }, ...sorted.map((o) => ({ value: o.value, label: o.text, disabled: o.disabled }))];
  })();

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const body = { staffId: v.staffId || null, ...(alsoClassTeacherOf.length > 0 ? { confirm: true } : {}), ...(running && v.effective ? { effective: v.effective } : {}), ...(v.reason.trim() ? { reason: v.reason.trim() } : {}) };
    try {
      if (target.kind === 'subject') {
        await setSubject({ schoolId, yearId: data.year.id, divisionId: target.division.id, subjectId: target.subject.subjectId, body: { part: target.seat.part, ...body } }).unwrap();
      } else {
        await setClass({ schoolId, yearId: data.year.id, divisionId: target.division.id, body: { role: target.role, ...body } }).unwrap();
      }
      toast(v.staffId ? `${title} of ${target.division.label} saved` : `${title} of ${target.division.label} cleared`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={title}
      subtitle={`${target.division.label}${target.division.stream ? ` · ${target.division.stream}` : ''}${isSubject ? ` · ${periods} periods a week` : ''}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {alsoClassTeacherOf.length > 0 ? 'Save anyway' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {alsoClassTeacherOf.length > 0 && (
          <Alert tone="warning" title={`${chosenTeacher?.name ?? 'This teacher'} is already class teacher of ${alsoClassTeacherOf.join(', ')}`}>
            A person can be class teacher of two divisions, for example when the school has few teachers or combines two divisions. Confirm that this is what you want.
          </Alert>
        )}
        {!running && <Alert tone="info">{data.year.name} has not started, so this is simply saved. A change made once the year is running keeps the history.</Alert>}
        {target.seat.next && (
          <Alert tone="info">
            {target.seat.next.staff?.name ?? 'No teacher'} takes over from {formatDate(target.seat.next.from)}. Saving here replaces that.
          </Alert>
        )}
        <Select {...register('staffId')} label="Teacher" options={options} error={errors.staffId?.message} helper={isSubject ? 'Teachers marked for this subject on their staff profile come first.' : 'A teacher can be class teacher of one division.'} />
        {running && (
          <TextField
            {...register('effective')}
            label="Starts on"
            type="date"
            min={data.can.backdate ? undefined : data.changeStarts ?? undefined}
            error={errors.effective?.message}
            helper={data.can.backdate ? 'Today or a later date. You can back-date it.' : 'Today or a later date. Only the Principal or a Trustee can back-date.'}
          />
        )}
        {replacing && (
          <TextField
            {...register('reason')}
            label="Reason"
            required
            maxLength={CHANGE_REASON_MAX}
            error={errors.reason?.message}
            helper={`Why the teacher changes, in at least ${CHANGE_REASON_MIN} characters. It is kept in the history.`}
          />
        )}
      </Form>
    </Drawer>
  );
}
