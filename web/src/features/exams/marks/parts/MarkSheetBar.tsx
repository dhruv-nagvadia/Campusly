import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { MarkSheetDto } from '@/api/dto/marks';
import { cn } from '@/lib/cn';
import { DeadlineText, FlagChip, StatusChip, TeacherTags } from './MarksChips';
import styles from '../marksSheet.module.css';

/**
 * Screen b4: the information strip under the title. On a phone it folds into one line (teacher and status) with a Details button; from 640 it is open.
 */
export function MarkSheetBar({ sheet }: { sheet: MarkSheetDto }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={styles.bar} aria-label="About this sheet">
      <div className={styles.barMain}>
        <p className={styles.barTeacher}>
          <span className={styles.label}>Teacher</span>
          <strong>{sheet.owner ? sheet.owner.name : 'Nobody allocated'}</strong>
        </p>
        <TeacherTags noTeacher={sheet.noTeacher} onLeave={sheet.onLeave} />
        <StatusChip status={sheet.status} label={sheet.statusLabel} />
        <button type="button" className={styles.detailsToggle} aria-expanded={open} aria-controls="mark-sheet-details" onClick={() => setOpen((o) => !o)}>
          Details
          <ChevronDown size={16} aria-hidden="true" className={cn(styles.chevron, open && styles.chevronOpen)} />
        </button>
      </div>
      <div id="mark-sheet-details" className={cn(styles.barExtra, open && styles.barExtraOpen)}>
        <DeadlineText deadline={sheet.deadline} overdue={sheet.overdue && sheet.status !== 'submitted' && sheet.status !== 'locked'} />
        <span className={styles.small}>{`Version ${sheet.version}`}</span>
        {sheet.submittedLine && <span className={styles.small}>{sheet.submittedLine}</span>}
        {sheet.behalf && (
          <span className={styles.small} title={sheet.behalf.reason}>
            {`${sheet.behalf.line}. Reason: ${sheet.behalf.reason}`}
          </span>
        )}
        {sheet.flag && <FlagChip flag={sheet.flag} showReasons />}
        {sheet.halfMarks && <span className={styles.small}>Half marks are allowed.</span>}
      </div>
    </section>
  );
}
