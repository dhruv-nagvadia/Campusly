import { CheckCircle2, GraduationCap, Lock, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MyDivisionDto, MyStudentDto } from '@/api/dto/placement';
import { useConfirmMyClassMutation, useGetMyClassQuery, useReportMyClassProblemMutation } from '@/api/endpoints/placement';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Modal, PageHeader, TextField, useToast, type Column } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { STUDENT_STATUS_LABELS } from '@/domain/students';
import { formatDate, maskMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { PROBLEM_NOTE_MAX, PROBLEM_NOTE_MIN } from '@/lib/validationPlacement';
import styles from '../placement.module.css';

/** Flow 9, screen 13: The class teacher sees their own students (no private data) and confirms the roll list. */
export function MyClassPage() {
  const { schoolId } = useSchoolArea();
  const query = useGetMyClassQuery({ schoolId });
  useDocumentTitle('My class');

  return (
    <div className={styles.page}>
      <PageHeader title="My class" subtitle={query.data ? [query.data.schoolName, query.data.yearName].filter(Boolean).join(' · ') : undefined} />
      <QueryState loading={query.isLoading} error={query.error} retry={() => void query.refetch()} lines={8}>
        {query.data &&
          (!query.data.isClassTeacher || query.data.divisions.length === 0 ? (
            <Card>
              <EmptyState icon={GraduationCap} title="You are not a class teacher this year.">
                When the Principal makes you the class teacher of a division, your students appear here.
              </EmptyState>
            </Card>
          ) : (
            query.data.divisions.map((d) => <Division key={d.id} division={d} schoolId={schoolId} />)
          ))}
      </QueryState>
    </div>
  );
}

function Division({ division: d, schoolId }: { division: MyDivisionDto; schoolId: string }) {
  const toast = useToast();
  const [confirm, confirming] = useConfirmMyClassMutation();
  const [reporting, setReporting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const run = async () => {
    setFormError(null);
    try {
      toast((await confirm({ schoolId, divisionId: d.id }).unwrap()).message);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const columns: Column<MyStudentDto>[] = [
    { key: 'roll', header: 'Roll no.', cell: (s) => s.roll ?? '-', width: '10%' },
    {
      key: 'name',
      header: 'Name',
      cell: (s) => (
        <span className={styles.tight}>
          <span>{s.name}</span>
          {s.status !== 'active' && <span className={styles.small}>{STUDENT_STATUS_LABELS[s.status]}</span>}
        </span>
      ),
    },
    { key: 'dob', header: 'Date of birth', cell: (s) => formatDate(s.dob) },
    { key: 'guardians', header: 'Guardians', cell: (s) => <Guardians student={s} /> },
    { key: 'alert', header: 'Alert', cell: (s) => (s.alert ? <span className={styles.alertText}>{s.alert}</span> : <span className={styles.small}>None</span>) },
  ];

  return (
    <Card
      title={`Class ${d.label}`}
      actions={
        <span className={styles.badges}>
          <Badge tone="neutral">{d.strength} students</Badge>
          {d.locked ? (
            <Badge tone="success">
              <Lock size={12} aria-hidden="true" /> Roll nos. locked
            </Badge>
          ) : (
            <Badge tone="neutral">Not locked</Badge>
          )}
          {d.confirmedBy && <Badge tone="info">Confirmed</Badge>}
        </span>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {d.confirmedBy && (
          <Alert tone="success">
            <span className={styles.inline}>
              <CheckCircle2 size={16} aria-hidden="true" />
              Confirmed by {d.confirmedBy}
              {d.confirmedAt ? ` on ${formatDate(d.confirmedAt)}` : ''}
            </span>
          </Alert>
        )}
        {d.problem && (
          <Alert tone="warning" title="You reported a problem">
            {d.problem.note} (sent to the Coordinator on {formatDate(d.problem.at)})
          </Alert>
        )}
        <div className={styles.actionRow}>
          <Button iconLeft={<CheckCircle2 size={16} aria-hidden="true" />} onClick={() => void run()} loading={confirming.isLoading} disabled={!d.canConfirm}>
            Confirm list
          </Button>
          <Button variant="secondary" iconLeft={<TriangleAlert size={16} aria-hidden="true" />} onClick={() => setReporting(true)}>
            Report a problem
          </Button>
        </div>
        {d.confirmReason && <p className={styles.small}>{d.confirmReason}</p>}

        {d.students.length === 0 ? (
          <p className={styles.muted}>No students in this division yet.</p>
        ) : (
          <>
            <div className={styles.tableOnly}>
              <DataTable caption={`Students of ${d.label}`} columns={columns} rows={d.students} rowKey={(s) => s.studentId} />
            </div>
            <div className={styles.cardsOnly}>
              {d.students.map((s) => (
                <div key={s.studentId} className={styles.itemCard}>
                  <div className={styles.itemHead}>
                    <strong>
                      {s.roll ? `${s.roll}. ` : ''}
                      {s.name}
                    </strong>
                    {s.status !== 'active' && <Badge tone="warning">{STUDENT_STATUS_LABELS[s.status]}</Badge>}
                  </div>
                  <span className={styles.small}>Born {formatDate(s.dob)}</span>
                  <Guardians student={s} />
                  {s.alert && <span className={styles.alertText}>{s.alert}</span>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {reporting && <ReportModal schoolId={schoolId} division={d} onClose={() => setReporting(false)} />}
    </Card>
  );
}

function Guardians({ student }: { student: MyStudentDto }) {
  if (student.guardians.length === 0) return <span className={styles.small}>None on record</span>;
  return (
    <span className={styles.tight}>
      {student.guardians.map((g) => (
        <span key={`${g.name}-${g.mobile}`} className={styles.guardian}>
          {g.name} ({g.relation}) <span className={styles.small}>{maskMobile(g.mobile)}</span>
        </span>
      ))}
    </span>
  );
}

function ReportModal({ schoolId, division, onClose }: { schoolId: string; division: MyDivisionDto; onClose: () => void }) {
  const toast = useToast();
  const [report, { isLoading }] = useReportMyClassProblemMutation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const run = async () => {
    setError(undefined);
    setFormError(null);
    if (note.trim().length < PROBLEM_NOTE_MIN) return setError(`Describe the problem in at least ${PROBLEM_NOTE_MIN} characters`);
    try {
      toast((await report({ schoolId, divisionId: division.id, body: { note: note.trim() } }).unwrap()).message);
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      if (fields?.note) setError(fields.note);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Report a problem"
      description={`Tell the Coordinator what is wrong with the list of ${division.label}. The division stays not locked.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            Send note
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="What is the problem?" required value={note} maxLength={PROBLEM_NOTE_MAX} onChange={(e) => setNote(e.target.value)} error={error} helper="For example, a student is missing or is in the wrong division." />
      </div>
    </Modal>
  );
}
