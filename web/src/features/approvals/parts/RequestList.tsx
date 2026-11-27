import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LinkedApprovalDto, RequestRowDto } from '@/api/dto/approvals';
import { Badge, Button, ButtonLink } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate, formatPaise, formatRelative } from '@/lib/format';
import type { Decision } from './DecisionModals';
import { iconFor, isResultsAction, isReviewStep, isTwoButton } from './helpers';
import { StateBadge, TypeBadge } from './RequestBadges';
import styles from '../approvals.module.css';

interface RowProps {
  row: RequestRowDto;
  showSchool: boolean;
  onOpen: (row: RequestRowDto) => void;
  onDecide: (d: Decision) => void;
  /** Show the Withdraw button for the maker (My requests). */
  allowWithdraw?: boolean;
  /** Show the decision buttons (Approvals inbox only). */
  allowDecide?: boolean;
}

export function RequestRow({ row, showSchool, onOpen, onDecide, allowWithdraw, allowDecide = true }: RowProps) {
  const review = isReviewStep(row);
  // A circular or a note to parents is returned or approved; the writer draws it back on the record itself.
  const circular = isTwoButton(row.action);
  return (
    <li className={cn(styles.row, row.status === 'Info requested' && styles.rowInfoRequested)}>
      <div className={styles.rowInfo}>
        <span className={styles.inline}>
          <TypeBadge label={row.actionLabel} />
          <StateBadge row={row} />
        </span>
        <button type="button" className={styles.rowTitle} onClick={() => onOpen(row)}>
          {row.title}
        </button>
        <span className={styles.rowMeta}>
          {row.amount > 0 && <span className={styles.amount}>{formatPaise(row.amount)}</span>}
          {row.stepText && <span>{row.stepText}</span>}
          <span>Raised by {row.makerName}</span>
          {showSchool && <span>{row.schoolName}</span>}
          <span>{formatDate(row.createdAt)}</span>
          <span>{row.no}</span>
        </span>
      </div>
      <div className={styles.rowActions}>
        {allowDecide && row.can.decide ? (
          <>
            {!circular && !isResultsAction(row.action) && (
              <Button size="sm" variant="secondary" onClick={() => onDecide({ kind: 'ask-info', row })}>
                Ask info
              </Button>
            )}
            <Button size="sm" variant="dangerSoft" onClick={() => onDecide({ kind: 'reject', row })}>
              {circular ? 'Return' : 'Reject'}
            </Button>
            <Button size="sm" onClick={() => onDecide({ kind: 'approve', row })}>
              {row.action === 'circular' ? 'Approve & send' : circular ? 'Approve' : review ? 'Send to Trustee' : row.can.needsOtp ? 'Approve with OTP' : 'Approve'}
            </Button>
          </>
        ) : (
          <>
            {allowWithdraw && row.can.withdraw && !circular && (
              <Button size="sm" variant="secondary" onClick={() => onDecide({ kind: 'withdraw', row })}>
                Withdraw
              </Button>
            )}
            {allowWithdraw && row.can.reply && (
              <Button size="sm" onClick={() => onDecide({ kind: 'reply', row })}>
                Reply
              </Button>
            )}
            {allowDecide && row.reason && <span className={styles.reason}>{row.reason}</span>}
          </>
        )}
      </div>
    </li>
  );
}

const KIND_LABEL: Record<LinkedApprovalDto['kind'], string> = {
  correction: 'Student correction',
  admission: 'Admission',
  receipt_cancel: 'Receipt cancel',
};

/** An older approval that keeps its own screen: a link row with no decision buttons here. */
export function LinkedRow({ item, showSchool }: { item: LinkedApprovalDto; showSchool: boolean }) {
  return (
    <li className={styles.row}>
      <div className={styles.rowInfo}>
        <span className={styles.inline}>
          <Badge tone="neutral">{KIND_LABEL[item.kind]}</Badge>
          <Badge tone={item.forYou ? 'info' : 'neutral'}>{item.forYou ? 'Needs you' : 'With others'}</Badge>
        </span>
        <Link to={item.href} className={styles.rowTitle}>
          {item.title}
        </Link>
        <span className={styles.rowMeta}>
          {item.raisedBy && <span>Raised by {item.raisedBy}</span>}
          {showSchool && <span>{item.schoolName}</span>}
          {item.at > 0 && <span>{formatDate(item.at)}</span>}
        </span>
      </div>
      <div className={styles.rowActions}>
        <ButtonLink size="sm" variant="secondary" to={item.href}>
          Open
        </ButtonLink>
      </div>
    </li>
  );
}

interface InboxRowProps {
  row: RequestRowDto;
  showSchool: boolean;
  selected: boolean;
  onOpen: (row: RequestRowDto) => void;
}

/** Approvals inbox: one request as a row to pick. Icon by type, title, who asked, state, how long ago and the amount. */
export function InboxRow({ row, showSchool, selected, onOpen }: InboxRowProps) {
  const Icon = iconFor(row.action);
  return (
    <li>
      <button type="button" className={cn(styles.inboxRow, selected && styles.inboxRowOn)} aria-current={selected || undefined} onClick={() => onOpen(row)}>
        <span className={styles.inboxIcon} aria-hidden="true">
          <Icon size={18} />
        </span>
        <span className={styles.inboxText}>
          <strong className={styles.inboxTitle}>{row.title}</strong>
          <span className={styles.small}>{[row.actionLabel, row.makerName, showSchool ? row.schoolName : ''].filter(Boolean).join(' · ')}</span>
          <span className={styles.inboxMeta}>
            <StateBadge row={row} />
            {row.stepText && <Badge tone="info">{row.stepText}</Badge>}
            <span>{formatRelative(row.createdAt)}</span>
            {row.amount > 0 && <span className={styles.amount}>{formatPaise(row.amount)}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Approvals inbox: an older approval that keeps its own screen, as a row that opens it. */
export function InboxLinkedRow({ item, showSchool }: { item: LinkedApprovalDto; showSchool: boolean }) {
  const Icon = iconFor(item.kind);
  return (
    <li>
      <Link to={item.href} className={styles.inboxRow}>
        <span className={styles.inboxIcon} aria-hidden="true">
          <Icon size={18} />
        </span>
        <span className={styles.inboxText}>
          <strong className={styles.inboxTitle}>{item.title}</strong>
          <span className={styles.small}>{[KIND_LABEL[item.kind], item.raisedBy ?? '', showSchool ? item.schoolName : ''].filter(Boolean).join(' · ')}</span>
          <span className={styles.inboxMeta}>
            <Badge tone={item.forYou ? 'info' : 'neutral'}>{item.forYou ? 'Needs you' : 'With others'}</Badge>
            {item.at > 0 && <span>{formatRelative(item.at)}</span>}
            <span>Opens its own screen</span>
          </span>
        </span>
        <ChevronRight size={18} aria-hidden="true" className={styles.inboxChevron} />
      </Link>
    </li>
  );
}
