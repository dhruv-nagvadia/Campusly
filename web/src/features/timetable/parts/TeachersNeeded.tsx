import { useState } from 'react';
import { Users } from 'lucide-react';
import type { AllocationDto, SubjectNeedDto } from '@/api/dto/timetable';
import { errorMessage } from '@/api/dto/common';
import {
  useSetSubjectTeachersMutation,
  useSetTeacherSubjectsMutation,
} from '@/api/endpoints/timetable';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Drawer,
  EmptyState,
  ProgressBar,
  useToast,
} from '@/components/ui';
import styles from '../timetable.module.css';

const periodsText = (n: number) => `${n} ${n === 1 ? 'period' : 'periods'}`;
const teachersText = (n: number) => `${n} ${n === 1 ? 'teacher' : 'teachers'}`;

/**
 * Flow 7, screen 1 (tab "Teachers needed"): what the classes need, subject by subject, and how many teachers that makes.
 * One teacher can teach several subjects, so a teacher's spare room is counted once, and the Principal can change
 * who is marked for a subject right here.
 */
export function TeachersNeeded({
  data,
  onSubject,
}: {
  data: AllocationDto;
  onSubject: (row: SubjectNeedDto) => void;
}) {
  const needs = data.needs;
  if (needs.rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={Users} title="No subjects with periods yet.">
          Set the periods per week of each class in Subjects and periods. The teachers needed are
          worked out from them.
        </EmptyState>
      </Card>
    );
  }
  const short = needs.rows.filter((r) => r.short > 0);
  return (
    <div className={styles.stack}>
      <Card title="Teachers the classes need">
        <div className={styles.summary}>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{needs.periods}</span>
            <span className={styles.small}>periods a week to teach</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{needs.needed}</span>
            <span className={styles.small}>teachers at {needs.usualLimit} periods each</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{needs.teachers}</span>
            <span className={styles.small}>
              teachers you have, with room for {needs.capacity} periods
            </span>
          </div>
        </div>
      </Card>
      {needs.more > 0 ? (
        <Alert tone="warning" title={`${teachersText(needs.more)} more needed`}>
          The classes need {needs.periods} periods a week and your teachers can take{' '}
          {needs.capacity} up to their limits. Add teachers in Staff, or raise a limit in Timetable
          rules.
        </Alert>
      ) : short.length > 0 ? (
        <Alert tone="info" title="You have enough teachers, but not for every subject">
          {short.map((r) => r.name).join(', ')} {short.length === 1 ? 'has' : 'have'} more periods
          than the teachers marked for {short.length === 1 ? 'it' : 'them'} can take. Mark more
          teachers for {short.length === 1 ? 'it' : 'them'}: a teacher can teach several subjects.
        </Alert>
      ) : (
        <Alert tone="success">
          Every subject has enough teachers marked to take all its periods.
        </Alert>
      )}
      <Card padded={false}>
        <div role="list">
          {needs.rows.map((r) => (
            <div key={r.subjectId} role="listitem" className={styles.needRow}>
              <span className={styles.seatName}>
                <strong>{r.name}</strong>
                <span className={styles.small}>{periodsText(r.periods)} a week in all classes</span>
              </span>
              <span className={styles.seatTeacher}>
                <span>
                  {r.given} of {r.periods} have a teacher
                </span>
                <ProgressBar
                  value={r.given}
                  max={Math.max(1, r.periods)}
                  label={`${r.name} periods with a teacher`}
                  tone={r.open === 0 ? 'success' : 'accent'}
                />
              </span>
              <span className={styles.seatTeacher}>
                <span className={styles.statusRow}>
                  {r.open === 0 ? (
                    <Badge tone="success">All given</Badge>
                  ) : r.short === 0 ? (
                    <Badge tone="info">{teachersText(r.marked)} can take it</Badge>
                  ) : (
                    <Badge tone="warning">
                      {r.hire === 1 ? '1 more teacher' : `${r.hire} more teachers`}
                    </Badge>
                  )}
                  <span className={styles.small}>{teachersText(r.marked)} marked</span>
                </span>
                {r.short > 0 && r.couldTeach.length > 0 && (
                  <span className={styles.small}>
                    Could also teach it:{' '}
                    {r.couldTeach.map((t) => `${t.name} (${periodsText(t.free)} free)`).join(', ')}
                  </span>
                )}
                {r.short > 0 && r.couldTeach.length === 0 && (
                  <span className={styles.small}>
                    No teacher has room left. {periodsText(r.short)} need a new teacher.
                  </span>
                )}
              </span>
              <span className={styles.seatActions}>
                {data.can.mark && (
                  <Button
                    size="sm"
                    variant={r.short > 0 ? 'secondary' : 'ghost'}
                    onClick={() => onSubject(r)}
                    aria-label={`Choose the teachers of ${r.name}`}
                  >
                    Teachers
                  </Button>
                )}
              </span>
            </div>
          ))}
        </div>
      </Card>
      <p className={styles.small}>
        A teacher can teach several subjects, so each teacher&apos;s free periods are counted once
        across all subjects. The number of teachers is an estimate at the usual limit of{' '}
        {needs.usualLimit} periods.
      </p>
    </div>
  );
}

/** Who can teach one subject: a tick list of the school's teachers, with how much room each has. */
export function SubjectTeachersDrawer({
  schoolId,
  data,
  row,
  onClose,
}: {
  schoolId: string;
  data: AllocationDto;
  row: SubjectNeedDto;
  onClose: () => void;
}) {
  const toast = useToast();
  const [save, { isLoading }] = useSetSubjectTeachersMutation();
  const [chosen, setChosen] = useState<Set<string>>(
    new Set(data.teachers.filter((t) => t.subjectIds.includes(row.subjectId)).map((t) => t.id)),
  );
  const [error, setError] = useState<string | null>(null);
  const toggle = (id: string, on: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const run = async () => {
    setError(null);
    try {
      await save({ schoolId, subjectId: row.subjectId, body: { staffIds: [...chosen] } }).unwrap();
      toast(`Teachers of ${row.name} saved`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={`Teachers of ${row.name}`}
      subtitle={`${periodsText(row.open)} still need a teacher`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            Save
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Alert tone="info">
          Tick everyone who can teach {row.name}. A teacher can be ticked for several subjects. This
          is the same list as &quot;Subjects they can teach&quot; on the staff profile, and it only
          decides who is offered first and who Fill empty seats may choose. Teachers already given{' '}
          {row.name} keep their classes.
        </Alert>
        <div className={styles.checkList}>
          {[...data.teachers]
            .sort((p, q) => q.limit - q.load - (p.limit - p.load) || p.name.localeCompare(q.name))
            .map((t) => {
              const free = Math.max(0, t.limit - t.load);
              return (
                <div key={t.id} className={styles.checkRow}>
                  <Checkbox
                    label={t.name}
                    checked={chosen.has(t.id)}
                    onChange={(e) => toggle(t.id, e.target.checked)}
                    helper={`${t.designation} · ${t.load} of ${t.limit} periods used, ${periodsText(free)} free`}
                  />
                </div>
              );
            })}
        </div>
      </div>
    </Drawer>
  );
}

/** The subjects one teacher can teach: a tick list of the subjects the classes need. */
export function TeacherSubjectsDrawer({
  schoolId,
  data,
  staffId,
  onClose,
}: {
  schoolId: string;
  data: AllocationDto;
  staffId: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [save, { isLoading }] = useSetTeacherSubjectsMutation();
  const teacher = data.teachers.find((t) => t.id === staffId);
  const listed = new Set(data.needs.rows.map((r) => r.subjectId));
  const [chosen, setChosen] = useState<Set<string>>(
    new Set((teacher?.subjectIds ?? []).filter((id) => listed.has(id))),
  );
  const [error, setError] = useState<string | null>(null);
  if (!teacher) return null;
  const toggle = (id: string, on: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const run = async () => {
    setError(null);
    // subjects the classes of this year do not use stay as they are
    const kept = teacher.subjectIds.filter((id) => !listed.has(id));
    try {
      await save({ schoolId, staffId, body: { subjectIds: [...kept, ...chosen] } }).unwrap();
      toast(`Subjects of ${teacher.name} saved`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const periods = [...chosen].reduce(
    (n, id) => n + (data.needs.rows.find((r) => r.subjectId === id)?.open ?? 0),
    0,
  );
  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={`Subjects of ${teacher.name}`}
      subtitle={`${teacher.designation} · ${teacher.load} of ${teacher.limit} periods used`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            Save
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Alert tone="info">
          Tick every subject this teacher can teach. One teacher can teach several.{' '}
          {periods > 0 ? `${periodsText(periods)} of these subjects have no teacher yet.` : ''}
        </Alert>
        <div className={styles.checkList}>
          {data.needs.rows.map((r) => (
            <div key={r.subjectId} className={styles.checkRow}>
              <Checkbox
                label={r.name}
                checked={chosen.has(r.subjectId)}
                onChange={(e) => toggle(r.subjectId, e.target.checked)}
                helper={
                  r.open === 0
                    ? 'Every period has a teacher'
                    : `${periodsText(r.open)} have no teacher yet`
                }
              />
            </div>
          ))}
        </div>
      </div>
    </Drawer>
  );
}
