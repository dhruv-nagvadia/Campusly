import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { PlanRequestDto, PlanRequestStatus } from '@/api/dto/syllabus';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { PlanRequestDialogs, type RequestDialog } from './PlanRequestDialogs';
import { planDay, planRange } from './planDraft';
import styles from './planDates.module.css';

const STATUS: Record<PlanRequestStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

const DECIDED_WORD: Record<PlanRequestStatus, string> = { pending: '', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn' };

interface Props {
  schoolId: string;
  items: PlanRequestDto[];
  /** Show the link to the planned dates of the request's division (not needed on the dates page itself). */
  showLink?: boolean;
  /** Short label for the list, used by screen readers. */
  label: string;
}

/** Cards of date-change requests with Approve, Reject and Withdraw by what the server allows. Used on the dates page and on the requests page. */
export function PlanRequestList({ schoolId, items, showLink = true, label }: Props) {
  const [dialog, setDialog] = useState<RequestDialog | null>(null);
  return (
    <>
      <ul className={styles.requestGrid} aria-label={label}>
        {items.map((r) => (
          <li key={r.id} className={styles.requestCard}>
            <div className={styles.requestHead}>
              <span className={styles.requestNo}>{r.number}</span>
              <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
            </div>
            <div className={styles.requestTitle}>
              <strong>{r.chapterName}</strong>
              <span className={styles.muted}>
                {r.divisionLabel} {r.subjectName}
              </span>
            </div>
            <p className={styles.dateChange}>
              <span>{r.oldStart && r.oldEnd ? planRange(r.oldStart, r.oldEnd) : 'No date yet'}</span>
              <ArrowRight size={16} aria-label="changes to" role="img" />
              <strong>{planRange(r.newStart, r.newEnd)}</strong>
            </p>
            <p className={styles.reasonText}>{r.reason}</p>
            <p className={styles.small}>
              Asked by {r.raisedBy.name}, {formatDateTime(r.raisedAt)}
            </p>
            {r.status !== 'pending' && r.decidedBy && r.decidedAt !== null && (
              <p className={styles.small}>
                {DECIDED_WORD[r.status]} by {r.decidedBy}, {formatDateTime(r.decidedAt)}
                {r.note ? `. Note: ${r.note}` : ''}
              </p>
            )}
            {r.status === 'pending' && !r.can.decide && !r.can.withdraw && r.readOnlyReason && <p className={styles.small}>{r.readOnlyReason}</p>}
            {(r.can.decide || r.can.withdraw || showLink) && (
              <div className={styles.requestActions}>
                {r.can.decide && (
                  <>
                    <Button size="sm" onClick={() => setDialog({ kind: 'approve', request: r })}>
                      Approve
                    </Button>
                    <Button size="sm" variant="dangerSoft" onClick={() => setDialog({ kind: 'reject', request: r })}>
                      Reject
                    </Button>
                  </>
                )}
                {r.can.withdraw && (
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'withdraw', request: r })}>
                    Withdraw request
                  </Button>
                )}
                {showLink && (
                  <Link className={styles.link} to={`/schools/${schoolId}/syllabus/dates/${r.divisionId}/${r.subjectId}`}>
                    Open planned dates
                    <span className="sr-only">
                      {' '}
                      of {r.divisionLabel} {r.subjectName}, requested {planDay(r.newStart)}
                    </span>
                  </Link>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <PlanRequestDialogs schoolId={schoolId} dialog={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
