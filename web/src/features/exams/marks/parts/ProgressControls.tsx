import { AlertTriangle, Check } from 'lucide-react';
import type { MarksClassButtonDto, MarksCountsDto } from '@/api/dto/marks';
import { MARKS_ENTRY_STATE_LABELS, MARKS_TEXTS, type MarkSheetStatus } from '@/domain/marks';
import { cn } from '@/lib/cn';
import { countOf } from '../marksGridUi';
import lock from '../marksLock.module.css';
import styles from '../marksBoard.module.css';

const CARDS: { key: MarkSheetStatus; label: string }[] = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'draft', label: 'In draft' },
  { key: 'not_started', label: 'Not started' },
];
/** 15b-2: the Locked card sits after the three, for the roles that see lock figures. */
const LOCKED_CARD: { key: MarkSheetStatus; label: string } = { key: 'locked', label: 'Locked' };

/** b1: the counts. Each of the first three is a button that filters the table by that status; pressing the active one clears the filter. */
export function CountCards({ counts, active, showLock, onPick }: { counts: MarksCountsDto; active: MarkSheetStatus | undefined; showLock: boolean; onPick: (s: MarkSheetStatus | undefined) => void }) {
  const value = (k: MarkSheetStatus): number => (k === 'submitted' ? counts.submitted : k === 'draft' ? counts.draft : k === 'locked' ? counts.locked : counts.notStarted);
  return (
    <ul className={showLock ? lock.cards5 : styles.cards4} aria-label="Sheets by status">
      {(showLock ? [...CARDS, LOCKED_CARD] : CARDS).map((c) => {
        const n = value(c.key);
        const on = active === c.key;
        return (
          <li key={c.key}>
            <button type="button" className={cn(styles.count, on && styles.countOn)} aria-pressed={on} aria-label={`${c.label}, ${n}${c.key === 'submitted' ? ` of ${countOf(counts.sheets, 'sheet')}` : ''}`} onClick={() => onPick(on ? undefined : c.key)}>
              <span className={styles.countNumber}>{c.key === 'submitted' ? `${n} of ${counts.sheets}` : n}</span>
              <span className={styles.countLabel}>{c.key === 'submitted' ? 'Sheets submitted' : c.label}</span>
            </button>
          </li>
        );
      })}
      {showLock && (
        <li>
          <div className={styles.count}>
            <span className={styles.countNumber}>{counts.changesAfterLock}</span>
            <span className={styles.countLabel}>Changes after lock</span>
          </div>
        </li>
      )}
    </ul>
  );
}

/** b1: All classes, then one button per class: a tick when all its sheets are submitted, else "3 pending". Classes not open are disabled with that word. */
export function ClassButtons({ classes, classId, onPick }: { classes: MarksClassButtonDto[]; classId: string | null; onPick: (id: string | null) => void }) {
  return (
    <div className={styles.classRow} role="group" aria-label="Classes">
      <button type="button" className={cn(styles.classButton, classId === null && styles.classOn)} aria-pressed={classId === null} onClick={() => onPick(null)}>
        All classes
      </button>
      {classes.map((c) => {
        const on = classId === c.classId;
        const closed = c.state === 'not_open';
        const detail = closed ? MARKS_ENTRY_STATE_LABELS.not_open : c.state === 'locked' ? 'Locked' : c.allSubmitted ? null : MARKS_TEXTS.pendingSheets(c.pending);
        return (
          <button
            key={c.classId}
            type="button"
            className={cn(styles.classButton, on && styles.classOn)}
            aria-pressed={on}
            disabled={closed}
            title={c.noTeacher > 0 ? `${countOf(c.noTeacher, 'sheet')} ${c.noTeacher === 1 ? 'has' : 'have'} no teacher` : undefined}
            onClick={() => onPick(c.classId)}
          >
            <span>{c.label}</span>
            {c.allSubmitted && c.state === 'open' ? (
              <span className={styles.classDetail}>
                <Check size={14} aria-hidden="true" />
                <span className="sr-only">All submitted</span>
              </span>
            ) : (
              detail && <span className={styles.classDetail}>{detail}</span>
            )}
            {c.noTeacher > 0 && (
              <span className={styles.classWarn}>
                <AlertTriangle size={14} aria-hidden="true" />
                <span className="sr-only">{`${countOf(c.noTeacher, 'sheet')} ${c.noTeacher === 1 ? 'has' : 'have'} no teacher`}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
