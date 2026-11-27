import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { AllocationDto, AllocDivisionDto, AllocSubjectDto } from '@/api/dto/timetable';
import { errorMessage } from '@/api/dto/common';
import { useFillAllocationMutation, useGetAllocationHistoryQuery, useGetTeacherLoadQuery, useSplitSubjectMutation } from '@/api/endpoints/timetable';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Drawer, EmptyState, Form, Modal, ProgressBar, Select, TextField, useToast } from '@/components/ui';
import { CHANGE_REASON_MAX, CHANGE_REASON_MIN } from '@/domain/timetable';
import { applyFieldErrors } from '@/lib/forms';
import { formatDate } from '@/lib/format';
import styles from '../timetable.module.css';

/* ---------- split a subject into theory and practical ---------- */

interface SplitValues {
  theoryStaff: string;
  theoryPeriods: string;
  practicalStaff: string;
  practicalPeriods: string;
  effective: string;
  reason: string;
}

export function SplitDrawer({ schoolId, data, division, subject, onClose }: { schoolId: string; data: AllocationDto; division: AllocDivisionDto; subject: AllocSubjectDto; onClose: () => void }) {
  const toast = useToast();
  const [split, { isLoading }] = useSplitSubjectMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const running = data.changeStarts !== null;
  const theory = subject.seats.find((s) => s.part === 'theory');
  const practical = subject.seats.find((s) => s.part === 'practical');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SplitValues>({
    defaultValues: {
      theoryStaff: theory?.staff?.id ?? subject.seats[0]?.staff?.id ?? '',
      theoryPeriods: String(theory?.periods ?? Math.max(1, subject.periods - 2)),
      practicalStaff: practical?.staff?.id ?? subject.seats[0]?.staff?.id ?? '',
      practicalPeriods: String(practical?.periods ?? Math.min(2, subject.periods - 1)),
      effective: data.changeStarts ?? '',
      reason: '',
    },
  });
  const options = [
    { value: '', label: 'Choose a teacher' },
    ...[...data.teachers]
      .sort((a, b) => Number(b.subjectIds.includes(subject.subjectId)) - Number(a.subjectIds.includes(subject.subjectId)))
      .map((t) => ({ value: t.id, label: `${t.name} · ${t.load}/${t.limit} periods${t.subjectIds.includes(subject.subjectId) ? '' : ' · not marked for this subject'}` })),
  ];

  const run = async (parts: { part: 'theory' | 'practical'; periods: number; staffId: string }[] | null, v: SplitValues) => {
    setFormError(null);
    try {
      await split({
        schoolId,
        yearId: data.year.id,
        divisionId: division.id,
        subjectId: subject.subjectId,
        body: { parts, ...(running && v.effective ? { effective: v.effective } : {}), ...(v.reason.trim() ? { reason: v.reason.trim() } : {}) },
      }).unwrap();
      toast(parts ? `${subject.name} of ${division.label} split` : `${subject.name} of ${division.label} back to one teacher`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<SplitValues>(e, setError)) setFormError(errorMessage(e));
    }
  };

  const submit = handleSubmit(async (v) => {
    let bad = false;
    if (!v.theoryStaff) {
      setError('theoryStaff', { message: 'Choose a teacher' });
      bad = true;
    }
    if (!v.practicalStaff) {
      setError('practicalStaff', { message: 'Choose a teacher' });
      bad = true;
    }
    const t = Number(v.theoryPeriods);
    const p = Number(v.practicalPeriods);
    if (!Number.isInteger(t) || t < 1) {
      setError('theoryPeriods', { message: 'Enter the periods' });
      bad = true;
    }
    if (!Number.isInteger(p) || p < 1) {
      setError('practicalPeriods', { message: 'Enter the periods' });
      bad = true;
    }
    if (!bad && t + p !== subject.periods) {
      setError('practicalPeriods', { message: `Theory and practical must add up to ${subject.periods}` });
      bad = true;
    }
    if (!bad && running && (v.reason.trim().length < CHANGE_REASON_MIN)) {
      setError('reason', { message: `Say why, in at least ${CHANGE_REASON_MIN} characters` });
      bad = true;
    }
    if (bad) return;
    await run(
      [
        { part: 'theory', periods: t, staffId: v.theoryStaff },
        { part: 'practical', periods: p, staffId: v.practicalStaff },
      ],
      v,
    );
  });

  const back = handleSubmit(async (v) => {
    if (running && v.reason.trim().length < CHANGE_REASON_MIN) {
      setError('reason', { message: `Say why, in at least ${CHANGE_REASON_MIN} characters` });
      return;
    }
    await run(null, v);
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={`Split ${subject.name}`}
      subtitle={`${division.label} · ${subject.periods} periods a week`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          {subject.split && (
            <Button variant="secondary" onClick={() => void back()} disabled={isLoading}>
              Back to one teacher
            </Button>
          )}
          <Button type="submit" form="split-form" loading={isLoading}>
            Save
          </Button>
        </div>
      }
    >
      <Form id="split-form" onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Alert tone="info">Theory and practical can have different teachers, for example a lab teacher. Together they make the {subject.periods} periods a week.</Alert>
        <div className={styles.pair}>
          <Select {...register('theoryStaff')} label="Theory teacher" required options={options} error={errors.theoryStaff?.message} />
          <TextField {...register('theoryPeriods')} label="Theory periods" required inputMode="numeric" error={errors.theoryPeriods?.message} />
          <Select {...register('practicalStaff')} label="Practical teacher" required options={options} error={errors.practicalStaff?.message} />
          <TextField {...register('practicalPeriods')} label="Practical periods" required inputMode="numeric" error={errors.practicalPeriods?.message} />
        </div>
        {running && <TextField {...register('effective')} label="Starts on" type="date" min={data.can.backdate ? undefined : (data.changeStarts ?? undefined)} error={errors.effective?.message} />}
        {running && (subject.seats.some((s) => s.staff) || subject.split) && (
          <TextField {...register('reason')} label="Reason" required maxLength={CHANGE_REASON_MAX} error={errors.reason?.message} helper={`In at least ${CHANGE_REASON_MIN} characters. It is kept in the history.`} />
        )}
      </Form>
    </Drawer>
  );
}

/* ---------- history of a division ---------- */

export function HistoryDrawer({ schoolId, data, division, onClose }: { schoolId: string; data: AllocationDto; division: AllocDivisionDto; onClose: () => void }) {
  const { data: history, isLoading, error, refetch } = useGetAllocationHistoryQuery({ schoolId, yearId: data.year.id, divisionId: division.id });
  return (
    <Drawer open onClose={onClose} title={`History of ${division.label}`} subtitle="Who taught or was class teacher, and from when" size="lg">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {history && history.rows.length === 0 ? (
          <EmptyState title="Nothing yet.">Teachers given to this division will be listed here.</EmptyState>
        ) : (
          <div>
            {history?.rows.map((r) => (
              <div key={r.id} className={styles.historyRow}>
                <strong>{r.what}</strong>
                <span>
                  {r.staff.name}, {r.to ? `${formatDate(r.from)} to ${formatDate(r.to)}` : `from ${formatDate(r.from)}`}
                </span>
                <span className={styles.small}>
                  By {r.by}
                  {r.reason ? ` · ${r.reason}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </QueryState>
    </Drawer>
  );
}

/* ---------- one teacher's classes ---------- */

export function TeacherLoadDrawer({ schoolId, data, staffId, onClose }: { schoolId: string; data: AllocationDto; staffId: string; onClose: () => void }) {
  const { data: load, isLoading, error, refetch } = useGetTeacherLoadQuery({ schoolId, yearId: data.year.id, staffId });
  return (
    <Drawer open onClose={onClose} title={load?.staff.name ?? 'Teacher'} subtitle="Classes and periods this week" size="lg">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {load && (
          <div className={styles.stack}>
            <div className={styles.tight}>
              <span>
                <strong>{load.load}</strong> of {load.limit} periods a week
              </span>
              <ProgressBar value={load.load} max={load.limit} label="Periods used" />
            </div>
            {load.classTeacherOf.length > 0 && <p>Class teacher of {load.classTeacherOf.join(', ')}.</p>}
            {load.rows.length === 0 ? (
              <EmptyState title="No subjects yet.">This teacher has not been given a subject in this year.</EmptyState>
            ) : (
              <div>
                {load.rows.map((r, i) => (
                  <div key={`${r.divisionId}-${i}`} className={styles.historyRow}>
                    <strong>
                      {r.division} · {r.what}
                    </strong>
                    <span className={styles.small}>{r.periods} periods a week</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </QueryState>
    </Drawer>
  );
}

/* ---------- fill the empty seats ---------- */

export function FillModal({ schoolId, data, classKey, onClose }: { schoolId: string; data: AllocationDto; classKey: string; onClose: () => void }) {
  const toast = useToast();
  const [fill, { isLoading }] = useFillAllocationMutation();
  const [scope, setScope] = useState<'class' | 'all'>(classKey ? 'class' : 'all');
  const [error, setError] = useState<string | null>(null);
  const targets = data.divisions.filter((d) => d.editable && d.missing > 0 && (scope === 'all' || d.classKey === classKey));
  const seats = targets.reduce((n, d) => n + d.missing, 0);

  const run = async () => {
    setError(null);
    try {
      const res = await fill({ schoolId, yearId: data.year.id, body: { divisionIds: targets.map((d) => d.id) } }).unwrap();
      toast(res.left === 0 ? `${res.assigned} seats filled` : `${res.assigned} seats filled, ${res.left} left (${res.noTeacher.join(', ')})`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Fill empty seats"
      description="Each empty seat goes to a teacher who is marked for the subject and has room in their weekly limit, starting with the one who has the most room. You can change any of them afterwards."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading} disabled={targets.length === 0}>
            Fill {seats} {seats === 1 ? 'seat' : 'seats'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {classKey && (
          <Select
            label="Fill for"
            value={scope}
            onChange={(e) => setScope(e.target.value === 'all' ? 'all' : 'class')}
            options={[
              { value: 'class', label: `${data.divisions.find((d) => d.classKey === classKey)?.className ?? classKey} only` },
              { value: 'all', label: 'All classes' },
            ]}
          />
        )}
        {targets.length === 0 ? <Alert tone="info">Nothing to fill here, or none of these classes is yours to change.</Alert> : <p className={styles.muted}>{seats} empty {seats === 1 ? 'seat' : 'seats'} in {targets.length} {targets.length === 1 ? 'division' : 'divisions'}.</p>}
      </div>
    </Modal>
  );
}
