import { Badge } from '@/components/ui';
import { SITTING_PLAN_STATE_LABELS } from '@/domain/examSeating';
import type { SittingDto } from '@/api/dto/examSeating';
import { dayText } from '../../sheet/sheetUi';
import { PLAN_STATE_TONE, plural } from '../seatingUi';
import styles from '../seating.module.css';

interface Props {
  sittings: SittingDto[];
  activeKey: string;
  onOpen: (key: string) => void;
  /** Below 1024 the list is hidden while a sitting is open (the page shows a back button). */
  hideNarrow: boolean;
}

/** "Class 7 Maths, Class 9 English". */
export const sittingClassesText = (s: SittingDto): string => s.classes.map((c) => `${c.label} ${c.papers}`).join(', ');

/** "3 of 12 unfilled", "All 12 filled" or "No duties yet". */
export function dutiesText(s: SittingDto): { text: string; unfilled: boolean } {
  const d = s.duties;
  if (d.needed === 0) return { text: 'No duties yet', unfilled: false };
  if (d.unfilled > 0) return { text: `${d.unfilled} of ${d.needed} unfilled`, unfilled: true };
  return { text: `All ${d.needed} filled`, unfilled: false };
}

/** The sittings of the exam by date: a card each. Tapping a card opens its plan. */
export function SittingList({ sittings, activeKey, onOpen, hideNarrow }: Props) {
  return (
    <ul className={hideNarrow ? `${styles.sittingList} ${styles.hideNarrow}` : styles.sittingList} aria-label="Sittings">
      {sittings.map((s) => {
        const duty = dutiesText(s);
        const active = s.key === activeKey;
        return (
          <li key={s.key}>
            <button type="button" className={active ? `${styles.sitting} ${styles.sittingActive}` : styles.sitting} aria-current={active ? 'true' : undefined} onClick={() => onOpen(s.key)}>
              <span className={styles.sittingHead}>
                <span className={styles.strong}>{dayText(s.date)}</span>
                <span className={styles.small}>{s.timeText}</span>
                {s.over && <Badge tone="neutral">Over</Badge>}
              </span>
              <span className={styles.sittingClasses}>{sittingClassesText(s)}</span>
              <span className={styles.small}>{plural(s.students, 'student')}</span>
              <span className={styles.tags}>
                <Badge tone={PLAN_STATE_TONE[s.plan.state]}>{SITTING_PLAN_STATE_LABELS[s.plan.state]}</Badge>
                <Badge tone={duty.unfilled ? 'danger' : 'neutral'}>{duty.text}</Badge>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
