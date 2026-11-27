import type { UndeliveredRowDto } from '@/api/dto/communication';
import { Badge, ButtonLink, Card, DataTable, type BadgeTone, type Column } from '@/components/ui';
import styles from './Undelivered.module.css';

export type UndeliveredReason = UndeliveredRowDto['reason'];

export const REASON_LABELS: Record<UndeliveredReason, string> = {
  no_mobile: 'No mobile number',
  not_receiving: 'Not receiving messages',
  all_failed: 'Every message failed',
};
export const REASONS = Object.keys(REASON_LABELS) as UndeliveredReason[];
const REASON_TONE: Record<UndeliveredReason, BadgeTone> = { no_mobile: 'danger', not_receiving: 'warning', all_failed: 'danger' };

const NOT_TIED = 'Not tied to a circular';

/** The same row key everywhere: a family can have several guardian rows, one per circular. */
export const undeliveredKey = (r: UndeliveredRowDto): string => `${r.familyId}|${r.guardianName}|${r.circularId ?? ''}|${r.reason}`;

function ReasonCell({ row }: { row: UndeliveredRowDto }) {
  return (
    <span className={styles.reason}>
      <Badge tone={REASON_TONE[row.reason]}>{REASON_LABELS[row.reason]}</Badge>
      {row.reasonText !== REASON_LABELS[row.reason] && <span className={styles.small}>{row.reasonText}</span>}
    </span>
  );
}

const mobileOf = (r: UndeliveredRowDto): string => r.mobile.trim() || 'No number';

function FixLink({ row }: { row: UndeliveredRowDto }) {
  return (
    <ButtonLink to={row.fixHref} size="sm" variant="secondary" className={styles.rowAction}>
      Fix number
      <span className="sr-only">{` for ${row.studentLabels}`}</span>
    </ButtonLink>
  );
}

const COLUMNS: Column<UndeliveredRowDto>[] = [
  {
    key: 'family',
    header: 'Family',
    cell: (r) => <strong>{r.studentLabels}</strong>,
  },
  {
    key: 'guardian',
    header: 'Guardian',
    cell: (r) => (
      <span className={styles.cellName}>
        <span>{r.guardianName}</span>
        <span className={styles.small}>{r.relation}</span>
      </span>
    ),
  },
  { key: 'mobile', header: 'Mobile', cell: (r) => <span className={styles.num}>{mobileOf(r)}</span> },
  { key: 'reason', header: 'Reason', cell: (r) => <ReasonCell row={r} /> },
  { key: 'circular', header: 'Circular', cell: (r) => r.circularTitle ?? NOT_TIED },
  { key: 'fix', header: 'Action', cell: (r) => <FixLink row={r} /> },
];

/** The rows as a table on a wide container and as cards below. Read only. */
export function UndeliveredList({ rows, caption }: { rows: UndeliveredRowDto[]; caption: string }) {
  return (
    <Card padded={false}>
      <div className={styles.switcher}>
        <div className={styles.tableWide}>
          <DataTable caption={caption} columns={COLUMNS} rows={rows} rowKey={undeliveredKey} />
        </div>
        <ul className={styles.cardsNarrow} aria-label={caption}>
          {rows.map((r) => (
            <li key={undeliveredKey(r)} className={styles.itemCard}>
              <strong>{r.studentLabels}</strong>
              <span className={styles.cellName}>
                <span>{r.guardianName}</span>
                <span className={styles.small}>{r.relation}</span>
              </span>
              <span className={styles.num}>{mobileOf(r)}</span>
              <ReasonCell row={r} />
              <span className={styles.small}>{r.circularTitle ?? NOT_TIED}</span>
              <FixLink row={r} />
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
