import { Check, Eye, Undo2 } from 'lucide-react';
import type { LessonPlanRowDto } from '@/api/dto/lessonPlans';
import { Badge, Button, DataTable, type Column } from '@/components/ui';
import { formatDate, formatTime } from '@/lib/format';
import { WEEK_STATE_LABEL, WEEK_STATE_TONE } from '../lessonPlanUi';
import { STATE_ICON, type BusyDecision } from './lessonPlanReviewUi';
import styles from '../lessonPlanReview.module.css';

/** "24 Oct, 5:12 pm" */
export const shortStamp = (at: number): string => `${formatDate(at).replace(/ \d{4}$/, '')}, ${formatTime(at)}`;

/** The state in words with an icon, so colour is never the only signal. */
export function StateChip({ state }: { state: LessonPlanRowDto['state'] }) {
  const Icon = STATE_ICON[state];
  return (
    <Badge tone={WEEK_STATE_TONE[state]}>
      <span className={styles.iconWord}>
        <Icon size={12} aria-hidden="true" />
        {WEEK_STATE_LABEL[state]}
      </span>
    </Badge>
  );
}

const sentText = (r: LessonPlanRowDto): string | null => (r.version !== null && r.submittedAt !== null ? `Version ${r.version}, sent ${shortStamp(r.submittedAt)}` : null);
const decidedText = (r: LessonPlanRowDto): string | null =>
  (r.state === 'approved' || r.state === 'returned') && r.reviewedBy && r.reviewedAt !== null ? `${r.state === 'approved' ? 'Approved' : 'Returned'} by ${r.reviewedBy}, ${shortStamp(r.reviewedAt)}` : null;

/** State, Late badge, the version line, who decided, the Return remark and the On leave note: the facts of one teacher's row. */
function Facts({ row }: { row: LessonPlanRowDto }) {
  const sent = sentText(row);
  const decided = decidedText(row);
  return (
    <div className={styles.cell}>
      <div className={styles.chips}>
        <StateChip state={row.state} />
        {row.late && <Badge tone="warning">Late</Badge>}
        {row.own && <Badge tone="neutral">Your plan</Badge>}
      </div>
      {row.number && <span className={styles.small}>{row.number}</span>}
      {sent && <span className={styles.small}>{sent}</span>}
      {decided && <span className={styles.small}>{decided}</span>}
      {row.state === 'returned' && row.remark && <p className={styles.remark}>{`Remark: ${row.remark}`}</p>}
      {row.note && <span className={styles.small}>{row.note}</span>}
    </div>
  );
}

interface Props {
  rows: LessonPlanRowDto[];
  busy: BusyDecision | null;
  onOpen: (row: LessonPlanRowDto) => void;
  onApprove: (row: LessonPlanRowDto) => void;
  onReturn: (row: LessonPlanRowDto) => void;
}

/** Open, Approve and Return of one row. Approve and Return belong to a Submitted plan; a button the person may not use is disabled with the server's reason as text. */
function Actions({ row, busy, onOpen, onApprove, onReturn }: Props & { row: LessonPlanRowDto }) {
  if (row.planId === null) return null;
  const deciding = row.state === 'submitted';
  const mine = busy?.planId === row.planId;
  const reason = deciding && (!row.can.approve || !row.can.return) ? row.readOnlyReason : null;
  return (
    <div className={styles.actions}>
      <div className={styles.actionRow}>
        <Button size="sm" variant="secondary" iconLeft={<Eye size={16} aria-hidden="true" />} disabled={!row.can.open} aria-label={`Open ${row.teacherName}'s plan`} onClick={() => onOpen(row)}>
          Open
        </Button>
        {deciding && (
          <>
            <Button size="sm" iconLeft={<Check size={16} aria-hidden="true" />} loading={mine && busy?.decision === 'approve'} disabled={!row.can.approve || busy !== null} aria-label={`Approve ${row.teacherName}'s plan`} onClick={() => onApprove(row)}>
              Approve
            </Button>
            <Button size="sm" variant="dangerSoft" iconLeft={<Undo2 size={16} aria-hidden="true" />} disabled={!row.can.return || busy !== null} aria-label={`Return ${row.teacherName}'s plan`} onClick={() => onReturn(row)}>
              Return
            </Button>
          </>
        )}
      </div>
      {reason && <p className={styles.small}>{reason}</p>}
    </div>
  );
}

/** One row per teacher: a table from 1024 wide, cards below. Both are drawn and the style sheet shows one. */
export function LessonPlanRows(props: Props) {
  const { rows } = props;
  const columns: Column<LessonPlanRowDto>[] = [
    {
      key: 'teacher',
      header: 'Teacher',
      width: '30%',
      cell: (r) => (
        <div className={styles.cell}>
          <span className={styles.teacher}>{r.teacherName}</span>
          <span className={styles.small}>{r.subjectsText}</span>
        </div>
      ),
    },
    { key: 'state', header: 'Plan', width: '38%', cell: (r) => <Facts row={r} /> },
    { key: 'actions', header: 'Actions', width: '32%', cell: (r) => <Actions row={r} {...props} /> },
  ];
  return (
    <>
      <div className={styles.tableWide}>
        <DataTable caption="Lesson plans by teacher" columns={columns} rows={rows} rowKey={(r) => r.key} />
      </div>
      <ul className={styles.cards} aria-label="Lesson plans by teacher">
        {rows.map((r) => (
          <li key={r.key} className={styles.card}>
            <div className={styles.cardHead}>
              <span className={styles.teacher}>{r.teacherName}</span>
            </div>
            <span className={styles.small}>{r.subjectsText}</span>
            <Facts row={r} />
            <Actions row={r} {...props} />
          </li>
        ))}
      </ul>
    </>
  );
}
