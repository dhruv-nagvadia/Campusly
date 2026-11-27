import { AlertTriangle, CalendarX, CheckCircle2, MinusCircle, TrendingUp, type LucideIcon } from 'lucide-react';
import type { ProgressStatusKey } from '@/api/dto/syllabusProgress';
import { Badge, ProgressBar } from '@/components/ui';
import { STATUS_TONE } from '../progressUi';
import styles from '../board.module.css';

const ICONS: Record<ProgressStatusKey, LucideIcon> = { behind: AlertTriangle, one_behind: MinusCircle, on_track: CheckCircle2, ahead: TrendingUp, no_plan: CalendarX };

/** The status against the plan: words from the server, a matching icon, never colour alone (D12). */
export function StatusChip({ status, label }: { status: ProgressStatusKey; label: string }) {
  const Icon = ICONS[status];
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span className={styles.chipInner}>
        <Icon size={14} aria-hidden="true" />
        {label}
      </span>
    </Badge>
  );
}

/** The same status as plain words with an icon, for the printed report (a badge fill does not print well in Dark). */
export function StatusText({ status, label }: { status: ProgressStatusKey; label: string }) {
  const Icon = ICONS[status];
  return (
    <span className={styles.statusText}>
      <Icon size={14} aria-hidden="true" />
      {label}
    </span>
  );
}

interface CoverProps {
  name: string;
  done: number;
  active: number;
  percent: number;
  /** "Planned by now: 6 (50%)" or "No dates yet", from the caller. */
  plannedText?: string | null;
}

/** A bar with the numbers beside it: "4 of 12 chapters (33%)". */
export function CoverBar({ name, done, active, percent, plannedText }: CoverProps) {
  if (active === 0) return <span className={styles.small}>No chapters to count.</span>;
  return (
    <div className={styles.cover}>
      <ProgressBar value={done} max={active} label={`Chapters done, ${name}`} />
      <span className={styles.coverText}>{`${done} of ${active} chapters (${percent}%)`}</span>
      {plannedText && <span className={styles.small}>{plannedText}</span>}
    </div>
  );
}
