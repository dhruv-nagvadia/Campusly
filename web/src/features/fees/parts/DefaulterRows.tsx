import { Link } from 'react-router-dom';
import type { DefaulterRowDto } from '@/api/dto/dues';
import { Badge, Button, ButtonLink, Checkbox, DataTable, type Column } from '@/components/ui';
import { formatDate, formatPaise } from '@/lib/format';
import duesStyles from '../dues.module.css';
import feeStyles from '../fees.module.css';
import { feesTabPath, noticePath, remindersPath } from './duesBits';
import { collectPath } from './ReceiptBits';

interface DefaulterRowsProps {
  rows: DefaulterRowDto[];
  schoolId: string;
  /** Cashier or Accountant on an open year: checkboxes, Collect fees, Send reminder and Demand notice. */
  canRemind: boolean;
  selected: ReadonlySet<string>;
  onToggle: (studentId: string) => void;
  /** The id being reminded right now (its button spins), or null. */
  sendingId: string | null;
  busy: boolean;
  onRemind: (studentId: string) => void;
}

const dash = '-';

function Name({ r, schoolId }: { r: DefaulterRowDto; schoolId: string }) {
  return (
    <span className={feeStyles.cellName}>
      <strong>
        <Link to={feesTabPath(schoolId, r.studentId)}>{r.name}</Link>
      </strong>
      <span className={feeStyles.small}>{`Admission no. ${r.admissionNo}`}</span>
      {r.left && (
        <span>
          <Badge tone="neutral">Left school</Badge>
        </span>
      )}
    </span>
  );
}

function Parent({ r }: { r: DefaulterRowDto }) {
  return (
    <span className={feeStyles.cellName}>
      <span>{r.parentName || dash}</span>
      <span className={feeStyles.small}>{r.parentMobile || 'No mobile number'}</span>
    </span>
  );
}

function Amount({ r }: { r: DefaulterRowDto }) {
  return (
    <>
      <strong className={`${feeStyles.num} ${duesStyles.dangerText}`}>{formatPaise(r.overdue)}</strong>
      {r.credit > 0 && <span className={feeStyles.small}>{`Credit ${formatPaise(r.credit)}`}</span>}
      {r.chequePending && <Badge tone="info">Cheque pending</Badge>}
    </>
  );
}

function LastReminder({ r, schoolId }: { r: DefaulterRowDto; schoolId: string }) {
  if (!r.lastReminder) return <span>Never</span>;
  return (
    <span className={feeStyles.cellName}>
      <Link to={remindersPath(schoolId, r.admissionNo)}>{formatDate(r.lastReminder.at)}</Link>
      <span className={feeStyles.small}>{r.lastReminder.label}</span>
    </span>
  );
}

/** The table from 1024 up and cards below, one row or card per child with the same actions. */
export function DefaulterRows({ rows, schoolId, canRemind, selected, onToggle, sendingId, busy, onRemind }: DefaulterRowsProps) {
  const actions = (r: DefaulterRowDto) => (
    <span className={duesStyles.rowActions}>
      {canRemind && (
        <ButtonLink to={collectPath(schoolId, r.studentId)} size="sm" variant="secondary" aria-label={`Collect fees for ${r.name}`}>
          Collect fees
        </ButtonLink>
      )}
      {canRemind && (
        <Button size="sm" variant="ghost" loading={sendingId === r.studentId} disabled={busy && sendingId !== r.studentId} aria-label={`Send reminder to the parent of ${r.name}`} onClick={() => onRemind(r.studentId)}>
          Send reminder
        </Button>
      )}
      {canRemind && (
        <ButtonLink to={noticePath(schoolId, [r.studentId])} size="sm" variant="ghost" aria-label={`Demand notice for ${r.name}`}>
          Demand notice
        </ButtonLink>
      )}
      <ButtonLink to={feesTabPath(schoolId, r.studentId)} size="sm" variant="ghost" aria-label={`Fees tab of ${r.name}`}>
        Fees tab
      </ButtonLink>
    </span>
  );

  const pick = (r: DefaulterRowDto) => <Checkbox label={<span className="sr-only">{`Select ${r.name}`}</span>} checked={selected.has(r.studentId)} onChange={() => onToggle(r.studentId)} />;

  const columns: Column<DefaulterRowDto>[] = [
    ...(canRemind ? [{ key: 'pick', header: 'Select', width: '1%', cell: pick } satisfies Column<DefaulterRowDto>] : []),
    { key: 'child', header: 'Child', width: '22%', cell: (r) => <Name r={r} schoolId={schoolId} /> },
    { key: 'class', header: 'Class', cell: (r) => <span>{r.className}</span> },
    { key: 'parent', header: 'Parent', cell: (r) => <Parent r={r} /> },
    {
      key: 'overdue',
      header: 'Overdue',
      align: 'right',
      cell: (r) => (
        <span className={duesStyles.amountCell}>
          <Amount r={r} />
        </span>
      ),
    },
    { key: 'fine', header: 'Fine', align: 'right', cell: (r) => <span className={feeStyles.num}>{r.fine > 0 ? formatPaise(r.fine) : dash}</span> },
    {
      key: 'since',
      header: 'Oldest due date',
      cell: (r) => (
        <span className={feeStyles.cellName}>
          <span className={feeStyles.num}>{formatDate(r.oldestDue)}</span>
          <span className={feeStyles.small}>{`${r.days} days overdue`}</span>
        </span>
      ),
    },
    { key: 'last', header: 'Last reminder', cell: (r) => <LastReminder r={r} schoolId={schoolId} /> },
    { key: 'act', header: 'Actions', align: 'right', cell: (r) => <span className={duesStyles.actionsCol}>{actions(r)}</span> },
  ];

  return (
    <>
      <div className={feeStyles.wideTableOnly}>
        <DataTable caption="Children with overdue fees" columns={columns} rows={rows} rowKey={(r) => r.studentId} />
      </div>
      <div className={feeStyles.wideCardsOnly}>
        {rows.map((r) => (
          <div key={r.studentId} className={feeStyles.itemCard}>
            <div className={feeStyles.itemHead}>
              <span className={duesStyles.cardNameRow}>
                {canRemind && pick(r)}
                <Name r={r} schoolId={schoolId} />
              </span>
              <span className={duesStyles.amountCard}>
                <Amount r={r} />
              </span>
            </div>
            <div className={duesStyles.cardLine}>
              <span>{r.className}</span>
              <span>{`${r.days} days overdue since ${formatDate(r.oldestDue)}`}</span>
            </div>
            <div className={duesStyles.cardLine}>
              <Parent r={r} />
              {r.fine > 0 && <span>{`Fine ${formatPaise(r.fine)}`}</span>}
            </div>
            <div className={duesStyles.cardLine}>
              <span>Last reminder</span>
              <LastReminder r={r} schoolId={schoolId} />
            </div>
            <div className={feeStyles.cardActions}>{actions(r)}</div>
          </div>
        ))}
      </div>
    </>
  );
}
