import { useId, useState } from 'react';
import type { LowRowDto } from '@/api/dto/attendanceLeave';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { DOCUMENT_LABELS, type DocumentState } from '@/domain/attendanceLeave';
import styles from '../low.module.css';

const DOC_TONE: Record<DocumentState, BadgeTone> = {
  none: 'neutral',
  pending: 'warning',
  received: 'success',
};
const toneOfLabel = (label: string): BadgeTone => {
  const state = (Object.keys(DOCUMENT_LABELS) as DocumentState[]).find(
    (k) => DOCUMENT_LABELS[k] === label,
  );
  return state ? DOC_TONE[state] : 'neutral';
};

/** The days that stay Absent but are Explained, with the certificate state of each. Expands in place. */
export function LowExplained({
  row,
}: {
  row: Pick<LowRowDto, 'studentId' | 'name' | 'explained'>;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const n = row.explained.length;
  if (n === 0) return <span className={styles.small}>None</span>;
  return (
    <div className={styles.explained}>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {`${n} explained ${n === 1 ? 'day' : 'days'}`}
        <span className="sr-only">{`, ${row.name}. ${open ? 'Hide' : 'Show'} the days`}</span>
      </Button>
      {open && (
        <ul
          id={listId}
          className={styles.explainedList}
          aria-label={`Explained days of ${row.name}`}
        >
          {row.explained.map((d) => (
            <li key={`${d.date}-${d.leaveNo}`} className={styles.explainedItem}>
              <strong>{d.dateText}</strong>
              <span>{d.reasonTypeLabel}</span>
              <Badge tone={toneOfLabel(d.documentLabel)}>{d.documentLabel}</Badge>
              <span className={styles.small}>{d.leaveNo}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
