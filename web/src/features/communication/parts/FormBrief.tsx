import { Link } from 'react-router-dom';
import type { CircularRowDto } from '@/api/dto/communication';
import { Badge, ProgressBar } from '@/components/ui';
import styles from '../responses.module.css';
import { dateText, num, unitOf } from './formText';

/** The figures of a poll or consent form on a list row: "260 of 412 families responded", a bar, the closing date or Closed, and the way to the results. */
export function FormBrief({ row, schoolId }: { row: Pick<CircularRowDto, 'id' | 'kind' | 'form'>; schoolId: string }) {
  const f = row.form;
  if (!f || row.kind === 'circular') return <span className={styles.small}>-</span>;
  const kind = row.kind === 'poll' ? 'poll' : 'consent';
  const word = kind === 'poll' ? 'responded' : 'answered';
  return (
    <span className={styles.brief}>
      <span className={styles.briefText}>
        <strong>{`${num(f.responded)} of ${num(f.total)}`}</strong>
        <span className={styles.small}>{`${unitOf(kind, f.total)} ${word}`}</span>
      </span>
      <ProgressBar value={f.responded} max={Math.max(1, f.total)} label={`${kind === 'poll' ? 'Families' : 'Children'} that ${word}`} tone="success" />
      <span className={styles.briefText}>
        {f.closed ? <Badge tone="neutral">Closed</Badge> : <span className={styles.small}>{`Closes on ${dateText(f.closesOn)}`}</span>}
        <Link className={styles.link} to={`/schools/${schoolId}/circulars/${row.id}/responses`} onClick={(e) => e.stopPropagation()}>
          Results
        </Link>
      </span>
    </span>
  );
}

/** One line under the header of a form: when it closes, and how many answered. */
export function FormStateLine({ row }: { row: Pick<CircularRowDto, 'kind' | 'form'> }) {
  const f = row.form;
  if (!f || row.kind === 'circular') return null;
  const kind = row.kind === 'poll' ? 'poll' : 'consent';
  return (
    <p className={styles.small}>{`${f.closed ? 'Closed' : `Closes on ${dateText(f.closesOn)}`} · ${num(f.responded)} of ${num(f.total)} ${unitOf(kind, f.total)} ${kind === 'poll' ? 'responded' : 'answered'}`}</p>
  );
}
