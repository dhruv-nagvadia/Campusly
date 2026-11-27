import { AlarmClock, CalendarClock, CheckCircle2, CircleDashed, CircleDot, Eye, EyeOff, Hand, HelpCircle, Hourglass, Printer, Undo2, UserCheck } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui';
import {
  RECHECK_STATUS_LABELS,
  RESULT_STATUS_LABELS,
  TRACKER_STATE_LABELS,
  type RecheckStatus,
  type ResultClassStatus,
  type TrackerState,
} from '@/domain/results';
import styles from '../results.module.css';

const STATUS_ICON = { not_published: CircleDashed, awaiting: Hourglass, scheduled: CalendarClock, published: CheckCircle2, withdrawn: Undo2, partly: CircleDot } as const;
const STATUS_TONE: Record<ResultClassStatus, BadgeTone> = { not_published: 'neutral', awaiting: 'warning', scheduled: 'info', published: 'success', withdrawn: 'danger', partly: 'accent' };

interface StatusProps {
  status: ResultClassStatus;
  /** The sentence of the server ("Scheduled for 5 Aug, 16:00", "Partly published, 1 of 2"); the plain label when omitted. */
  label?: string;
}

/** The publication status of a division or a class: an icon and the words, never colour alone. */
export function ResultStatusChip({ status, label }: StatusProps) {
  const Icon = STATUS_ICON[status];
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span className={styles.iconWord}>
        <Icon size={14} aria-hidden="true" />
        {label ?? (status === 'partly' ? 'Partly published' : RESULT_STATUS_LABELS[status])}
      </span>
    </Badge>
  );
}

/** "Held: a marks change is waiting" on a Scheduled row that a pending change stopped. */
export function HeldChip({ text }: { text: string }) {
  return (
    <Badge tone="warning">
      <span className={styles.iconWord}>
        <AlarmClock size={14} aria-hidden="true" />
        {text}
      </span>
    </Badge>
  );
}

const TRACKER_ICON = { not_opened: EyeOff, seen: Eye, acknowledged: CheckCircle2, informed: Hand, printed: Printer } as const;
const TRACKER_TONE: Record<TrackerState, BadgeTone> = { not_opened: 'neutral', seen: 'info', acknowledged: 'success', informed: 'accent', printed: 'accent' };

/** The state of a student in the tracker (c6). */
export function TrackerChip({ state, label }: { state: TrackerState; label?: string }) {
  const Icon = TRACKER_ICON[state];
  return (
    <Badge tone={TRACKER_TONE[state]}>
      <span className={styles.iconWord}>
        <Icon size={14} aria-hidden="true" />
        {label ?? TRACKER_STATE_LABELS[state]}
      </span>
    </Badge>
  );
}

/** Open, Overdue (danger) or Answered of a re-check request (c7). */
export function RecheckChip({ status, overdue }: { status: RecheckStatus; overdue: boolean }) {
  if (status === 'answered') {
    return (
      <Badge tone="success">
        <span className={styles.iconWord}>
          <UserCheck size={14} aria-hidden="true" />
          {RECHECK_STATUS_LABELS.answered}
        </span>
      </Badge>
    );
  }
  return overdue ? (
    <Badge tone="danger">
      <span className={styles.iconWord}>
        <AlarmClock size={14} aria-hidden="true" />
        Overdue
      </span>
    </Badge>
  ) : (
    <Badge tone="warning">
      <span className={styles.iconWord}>
        <HelpCircle size={14} aria-hidden="true" />
        {RECHECK_STATUS_LABELS.open}
      </span>
    </Badge>
  );
}
