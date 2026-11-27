import { FileText } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { HomeworkDetailDto, SubmissionDto, SubmissionStatus } from '@/api/dto/diary';
import { useGetSubmissionQuery, useReviewSubmissionMutation } from '@/api/endpoints/diary';
import { Alert, Badge, Button, Drawer, Skeleton, TextArea, useToast } from '@/components/ui';
import { checkRemark, dayMonth, REMARK_MAX } from '@/domain/diary';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { serverFields } from '../../students/forms';
import styles from '../diary.module.css';
import { istToday, SUBMISSION_LABEL, SUBMISSION_TONE } from './HomeworkUi';

interface Props {
  schoolId: string;
  homework: HomeworkDetailDto;
  studentId: string;
  /** Opens another child (or null closes the drawer). */
  onStudent: (studentId: string | null) => void;
}

const fileLine = (kind: 'photo' | 'pdf', name: string, size: number) =>
  `${kind === 'pdf' ? 'PDF' : 'Photo'} · ${name} · ${formatFileSize(size)}`;

/** The decision the teacher took, in words: "Reviewed by Kavita Desai, 15 Oct: Good work". */
function decisionLine(s: SubmissionDto): string | null {
  if (s.status === 'submitted' || !s.reviewedBy || s.reviewedAt === null) return null;
  const lead = s.status === 'reviewed' ? 'Reviewed' : 'Asked to redo';
  return `${lead} by ${s.reviewedBy}, ${dayMonth(istToday(s.reviewedAt))}${s.remark ? `: ${s.remark}` : '.'}`;
}

/** Flow 14b-I, screen B4: the review drawer of B3. The child is the address's `student`, so a refresh opens the same child. */
export function SubmissionDrawer({ schoolId, homework, studentId, onStudent }: Props) {
  // currentData, not data: while the next child loads, the previous child's work must not show under the new name.
  const {
    currentData: data,
    isFetching,
    error,
    refetch,
  } = useGetSubmissionQuery({ schoolId, homeworkId: homework.id, studentId });
  const isLoading = isFetching && !data;
  const row = homework.studentRows.find((r) => r.studentId === studentId);
  const title = `${data?.studentName ?? row?.name ?? 'Child'}'s work`;
  const close = () => onStudent(null);
  const notFound = isApiError(error) && error.status === 404;

  return (
    <Drawer
      open
      onClose={close}
      title={title}
      subtitle={`${homework.title}${(data?.roll ?? row?.roll) != null ? ` · Roll ${data?.roll ?? row?.roll}` : ''}`}
    >
      {isLoading ? (
        <Skeleton lines={8} />
      ) : notFound && !data ? (
        <div className={styles.drawerBody}>
          <Alert tone="info">This child has not submitted yet.</Alert>
          <div>
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
          </div>
        </div>
      ) : error && !data ? (
        <Alert
          tone="danger"
          title="We could not load this"
          action={
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      ) : data ? (
        <Body
          key={data.studentId}
          schoolId={schoolId}
          homework={homework}
          data={data}
          onStudent={onStudent}
        />
      ) : null}
    </Drawer>
  );
}

function Body({
  schoolId,
  homework,
  data,
  onStudent,
}: {
  schoolId: string;
  homework: HomeworkDetailDto;
  data: SubmissionDto;
  onStudent: Props['onStudent'];
}) {
  const toast = useToast();
  const [review, { isLoading: busy }] = useReviewSubmissionMutation();
  const [deciding, setDeciding] = useState<'reviewed' | 'redo' | null>(null);
  const [remark, setRemark] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const nameOf = (id: string | null) =>
    homework.studentRows.find((r) => r.studentId === id)?.name ?? '';
  const decision = decisionLine(data);

  // After a decision the drawer moves on to the next child in roll order who is still Submitted.
  const nextWaiting = (): string | null => {
    const rows = homework.studentRows;
    const at = rows.findIndex((r) => r.studentId === data.studentId);
    const after = rows.slice(at + 1).find((r) => r.submission?.status === 'submitted');
    return after?.studentId ?? null;
  };

  const decide = async (kind: 'reviewed' | 'redo') => {
    setFormError(null);
    const problem = checkRemark(remark, kind === 'redo');
    setError(problem ?? undefined);
    if (problem) return;
    setDeciding(kind);
    try {
      const r = await review({
        schoolId,
        homeworkId: homework.id,
        body: {
          studentId: data.studentId,
          decision: kind,
          ...(remark.trim() ? { remark: remark.trim() } : {}),
        },
      }).unwrap();
      const next = nextWaiting();
      toast(next ? `${r.message}. Next: ${nameOf(next)}.` : r.message);
      if (next) onStudent(next);
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.remark) setError(fields.remark);
      else setFormError(errorMessage(e));
    } finally {
      setDeciding(null);
    }
  };

  const status: SubmissionStatus = data.status;
  return (
    <div className={styles.drawerBody}>
      <div className={styles.status}>
        <ul className={styles.chips} aria-label="Status">
          <li>
            <Badge tone={SUBMISSION_TONE[status]}>{SUBMISSION_LABEL[status]}</Badge>
          </li>
          {data.late && (
            <li>
              <Badge tone="warning">Late</Badge>
            </li>
          )}
        </ul>
        <p
          className={styles.small}
        >{`Sent ${formatDateTime(data.submittedAt)} by ${data.uploadedByName}${data.uploadedBy === 'student' ? ' (student)' : ''}`}</p>
      </div>

      <div className={styles.fileTile}>
        <ul className={styles.files} aria-label="Files">
          {data.files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={styles.file}>
              <FileText size={16} aria-hidden="true" />
              <span className={styles.fileName}>{fileLine(f.kind, f.name, f.size)}</span>
            </li>
          ))}
        </ul>
        <p className={styles.small}>Files open in the real app.</p>
      </div>

      {decision && <Alert tone={status === 'redo' ? 'warning' : 'success'}>{decision}</Alert>}

      {data.history.length > 0 && (
        <details className={styles.history}>
          <summary>{`Earlier uploads (${data.history.length})`}</summary>
          <ul className={styles.timeline}>
            {data.history.map((h, i) => (
              <li key={`${h.at}-${i}`} className={styles.event}>
                <span>{`${formatDateTime(h.at)} · ${SUBMISSION_LABEL[h.status]}`}</span>
                <span className={styles.small}>{h.files.map((f) => f.name).join(', ')}</span>
                {h.remark && <span className={styles.small}>{h.remark}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {formError && <Alert tone="danger">{formError}</Alert>}

      {data.can.review ? (
        <>
          <TextArea
            label="Remark"
            rows={3}
            value={remark}
            onChange={(e) => {
              setRemark(e.target.value);
              setError(undefined);
            }}
            error={error}
            helper={`${remark.trim().length} of ${REMARK_MAX}. Optional for Review; write what to do again for Ask to redo.`}
            disabled={busy}
          />
          <div className={styles.footerGroup}>
            <Button
              loading={deciding === 'reviewed'}
              disabled={busy}
              onClick={() => void decide('reviewed')}
            >
              Review
            </Button>
            <Button
              variant="secondary"
              loading={deciding === 'redo'}
              disabled={busy}
              onClick={() => void decide('redo')}
            >
              Ask to redo
            </Button>
          </div>
        </>
      ) : (
        data.readOnlyReason && <p className={styles.reasonLine}>{data.readOnlyReason}</p>
      )}

      <div className={styles.footerGroup}>
        <Button
          variant="secondary"
          size="sm"
          disabled={!data.prevStudentId || busy}
          onClick={() => onStudent(data.prevStudentId)}
        >
          Previous child
          {data.prevStudentId && (
            <span className="sr-only">{`: ${nameOf(data.prevStudentId)}`}</span>
          )}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!data.nextStudentId || busy}
          onClick={() => onStudent(data.nextStudentId)}
        >
          Next child
          {data.nextStudentId && (
            <span className="sr-only">{`: ${nameOf(data.nextStudentId)}`}</span>
          )}
        </Button>
      </div>
    </div>
  );
}
