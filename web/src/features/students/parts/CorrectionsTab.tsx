import { FilePenLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StudentCorrectionDto } from '@/api/dto/students';
import { useGetStudentCorrectionsQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, EmptyState, type BadgeTone } from '@/components/ui';
import { CORRECTION_STATUS_LABELS, type CorrectionStatus } from '@/domain/students';
import { formatDate } from '@/lib/format';
import styles from '../students.module.css';

const TONE: Record<CorrectionStatus, BadgeTone> = { pending: 'warning', approved: 'success', rejected: 'danger' };

interface CorrectionsTabProps {
  schoolId: string;
  studentId: string;
  onRequest: () => void;
}

/** Flow 9, screen 8: correction requests of one student. Name, date of birth and gender change only with a document and an approval. */
export function CorrectionsTab({ schoolId, studentId, onRequest }: CorrectionsTabProps) {
  const { data, isLoading, error, refetch } = useGetStudentCorrectionsQuery({ schoolId, studentId });

  const row = (k: StudentCorrectionDto) => (
    <li key={k.id} className={styles.itemCard}>
      <span className={styles.itemHead}>
        <strong>{k.fieldLabel}</strong>
        <Badge tone={TONE[k.status]}>{CORRECTION_STATUS_LABELS[k.status]}</Badge>
      </span>
      <div className={styles.compare}>
        <span className={styles.compareBox}>
          <span className={styles.docMeta}>Now</span>
          <span>{k.oldDisplay || 'Empty'}</span>
        </span>
        <span className={`${styles.compareBox} ${styles.compareNew}`}>
          <span className={styles.docMeta}>Correct value</span>
          <strong>{k.newDisplay}</strong>
        </span>
      </div>
      <span className={styles.docMeta}>{k.reason}</span>
      <span className={styles.docMeta}>
        Raised by {k.raisedBy} on {formatDate(k.raisedAt)} · Document {k.documentName}
      </span>
      {k.status !== 'pending' && k.decidedBy && (
        <span className={styles.docMeta}>
          {CORRECTION_STATUS_LABELS[k.status]} by {k.decidedBy}
          {k.decidedAt ? ` on ${formatDate(k.decidedAt)}` : ''}
          {k.decisionReason ? `. ${k.decisionReason}` : ''}
        </span>
      )}
      {k.status === 'pending' && (
        <span className={styles.docMeta}>
          Sent to the Principal for approval.
          {k.canDecide ? (
            <>
              {' '}
              <Link to={`/schools/${schoolId}/students/corrections`}>Open Record corrections</Link>
            </>
          ) : null}
        </span>
      )}
    </li>
  );

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={4}>
      {data && (
        <div className={styles.stack}>
          {data.reason && !data.can.request && <Alert tone="info">{data.reason}</Alert>}
          <div>
            <Button onClick={onRequest} disabled={!data.can.request} title={data.can.request ? undefined : (data.reason ?? undefined)}>
              Request correction
            </Button>
          </div>
          {data.items.length === 0 ? (
            <EmptyState icon={FilePenLine} title="No correction requests.">
              Name, date of birth and gender are changed only with a document and the Principal's approval.
            </EmptyState>
          ) : (
            <ul className={styles.timeline}>{data.items.map(row)}</ul>
          )}
        </div>
      )}
    </QueryState>
  );
}
