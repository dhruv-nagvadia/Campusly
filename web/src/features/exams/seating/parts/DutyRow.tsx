import { AlertTriangle, Trash2, UserPlus } from 'lucide-react';
import type { DutyDto } from '@/api/dto/examSeating';
import { Badge, Button } from '@/components/ui';
import { DUTY_ROLE_LABELS, SEATING_TEXTS } from '@/domain/examSeating';
import { CONFLICT_TONE } from '../seatingUi';
import styles from '../duties.module.css';

interface Props {
  duty: DutyDto;
  /** The caller may assign and remove (hidden for a reader). */
  canAssign: boolean;
  /** Why the buttons are disabled for this duty (the sitting is over, the year is closed), or null. */
  lockedWhy: string | null;
  /** Why Remove is disabled (the last invigilator of a room), or null. */
  removeWhy: string | null;
  onAssign: (duty: DutyDto) => void;
  onRemove: (duty: DutyDto) => void;
}

/** One duty: the person and designation (or a red Unfilled), Draft or Published, the conflicts, "Earlier: ..." after a change, and Assign and Remove. */
export function DutyRow({ duty, canAssign, lockedWhy, removeWhy, onAssign, onRemove }: Props) {
  const unfilled = duty.status === 'unfilled' || !duty.staffName;
  const where = duty.roomName ?? 'the reserve';
  const locked = lockedWhy !== null || !duty.canChange;
  const why = lockedWhy ?? (duty.canChange ? undefined : 'You cannot change this duty.');
  return (
    <li className={`${styles.duty} ${unfilled ? styles.dutyUnfilled : ''}`}>
      <div className={styles.dutyMain}>
        <div className={styles.dutyWho}>
          {unfilled ? (
            <Badge tone="danger">{SEATING_TEXTS.unfilledDuty}</Badge>
          ) : (
            <>
              <span className={styles.strong}>{duty.staffName}</span>
              {duty.designation && <span className={styles.small}>{duty.designation}</span>}
            </>
          )}
          {duty.role === 'reserve' && <Badge tone="info">{DUTY_ROLE_LABELS.reserve}</Badge>}
          {!unfilled && <Badge tone={duty.published ? 'success' : 'neutral'}>{duty.published ? 'Published' : 'Draft'}</Badge>}
          {duty.onDutyId && <Badge tone="info">On proxy board</Badge>}
        </div>
        {duty.changedFrom && <p className={styles.small}>{duty.changedFrom}</p>}
        {duty.conflicts.length > 0 && (
          <ul className={styles.conflicts} aria-label={`Conflicts of the duty in ${where}`}>
            {duty.conflicts.map((c) => (
              <li key={`${c.code}-${c.text}`} className={styles.conflict}>
                <Badge tone={CONFLICT_TONE[c.severity]}>
                  <span className={styles.iconWord}>
                    <AlertTriangle size={12} aria-hidden="true" />
                    {c.severity === 'error' ? 'Problem' : 'Check'}
                  </span>
                </Badge>
                <span className={styles.small}>{c.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {canAssign && (
        <div className={styles.dutyButtons}>
          <Button size="sm" variant="secondary" iconLeft={<UserPlus size={14} aria-hidden="true" />} disabled={locked} title={why} onClick={() => onAssign(duty)} aria-label={`${unfilled ? 'Assign a person to' : 'Change the person on'} the duty in ${where}`}>
            {unfilled ? 'Assign' : 'Change'}
          </Button>
          <Button size="sm" variant="ghost" iconLeft={<Trash2 size={14} aria-hidden="true" />} disabled={locked || !!removeWhy} title={why ?? removeWhy ?? undefined} onClick={() => onRemove(duty)} aria-label={`Remove the duty in ${where}`}>
            Remove
          </Button>
        </div>
      )}
    </li>
  );
}
