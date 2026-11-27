import { CheckCircle2, CircleDashed, Flag, Lock, PencilLine, UserX } from 'lucide-react';
import type { MarksFlagDto } from '@/api/dto/marks';
import { Badge } from '@/components/ui';
import { MARK_SHEET_STATUS_LABELS, MARKS_ENTRY_STATE_LABELS, MARKS_TEXTS, type MarkSheetStatus, type MarksEntryState } from '@/domain/marks';
import { ENTRY_TONE, shortDate, STATUS_TONE } from '../marksGridUi';
import styles from '../marks.module.css';

const STATUS_ICON = { not_started: CircleDashed, draft: PencilLine, submitted: CheckCircle2, locked: Lock } as const;

/** The status of a sheet: an icon and the word, never colour alone. */
export function StatusChip({ status, label }: { status: MarkSheetStatus; label?: string }) {
  const Icon = STATUS_ICON[status];
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span className={styles.iconWord}>
        <Icon size={14} aria-hidden="true" />
        {label ?? MARK_SHEET_STATUS_LABELS[status]}
      </span>
    </Badge>
  );
}

/** The state of marks entry of an exam or a class. */
export function EntryChip({ state, label }: { state: MarksEntryState; label?: string }) {
  return <Badge tone={ENTRY_TONE[state]}>{label ?? MARKS_ENTRY_STATE_LABELS[state]}</Badge>;
}

/** The Check flag (M11): information only. The reasons are in the tooltip and, with `showReasons`, under the chip. */
export function FlagChip({ flag, showReasons = false }: { flag: MarksFlagDto; showReasons?: boolean }) {
  return (
    <span className={styles.flagWrap}>
      <Badge tone="warning">
        <span className={styles.iconWord} title={flag.texts.join(' ')}>
          <Flag size={14} aria-hidden="true" />
          Check
        </span>
      </Badge>
      {showReasons && (
        <span className={styles.small}>{flag.texts.join(' ')}</span>
      )}
    </span>
  );
}

/** "No teacher allocated" (danger) and "On leave" tags of a sheet. */
export function TeacherTags({ noTeacher, onLeave }: { noTeacher: boolean; onLeave: boolean }) {
  return (
    <>
      {noTeacher && (
        <Badge tone="danger">
          <span className={styles.iconWord}>
            <UserX size={14} aria-hidden="true" />
            {MARKS_TEXTS.noTeacher}
          </span>
        </Badge>
      )}
      {onLeave && <Badge tone="warning">{MARKS_TEXTS.onLeave}</Badge>}
    </>
  );
}

/** "Deadline 8 Dec", or in the danger tone "Deadline passed on 8 Dec" while the sheet is not submitted. */
export function DeadlineText({ deadline, overdue }: { deadline: string | null; overdue: boolean }) {
  if (!deadline) return null;
  return overdue ? (
    <span className={styles.danger}>{`Deadline passed on ${shortDate(deadline)}`}</span>
  ) : (
    <span className={styles.small}>{`Deadline ${shortDate(deadline)}`}</span>
  );
}
