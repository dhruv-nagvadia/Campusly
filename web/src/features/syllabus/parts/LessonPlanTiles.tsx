import { AlarmClock, AlertTriangle, CheckCircle2, Clock, Plane, Undo2, type LucideIcon } from 'lucide-react';
import type { LessonPlanReviewState, LessonPlanTilesDto } from '@/api/dto/lessonPlans';
import { cn } from '@/lib/cn';
import styles from '../lessonPlanReview.module.css';

interface Props {
  tiles: LessonPlanTilesDto;
  tab: LessonPlanReviewState;
  onTab: (tab: LessonPlanReviewState) => void;
}

interface TileSpec {
  key: string;
  label: string;
  value: string;
  icon: LucideIcon;
  /** The tab a tile with a number opens; none for a figure that has no tab (Sent or approved, Late). */
  tab?: LessonPlanReviewState;
  count: number;
  danger?: boolean;
}

/** The week at a glance: words, a number and an icon. A tile with a number opens its tab. */
export function LessonPlanTiles({ tiles, tab, onTab }: Props) {
  const specs: TileSpec[] = [
    { key: 'sent', label: 'Sent or approved', value: `${tiles.sent} of ${tiles.required}`, icon: CheckCircle2, count: 0 },
    { key: 'submitted', label: 'Waiting for review', value: String(tiles.submitted), icon: Clock, tab: 'submitted', count: tiles.submitted },
    { key: 'returned', label: 'Returned', value: String(tiles.returned), icon: Undo2, tab: 'returned', count: tiles.returned },
    { key: 'not_submitted', label: 'Not submitted', value: String(tiles.notSubmitted), icon: AlertTriangle, tab: 'not_submitted', count: tiles.notSubmitted, danger: tiles.notSubmitted > 0 },
    { key: 'on_leave', label: 'On leave', value: String(tiles.onLeave), icon: Plane, tab: 'on_leave', count: tiles.onLeave },
    { key: 'late', label: 'Late', value: String(tiles.late), icon: AlarmClock, count: 0 },
  ];
  return (
    <ul className={styles.tiles} aria-label="Lesson plans this week">
      {specs.map((s) => {
        const Icon = s.icon;
        const body = (
          <>
            <span className={styles.tileLabel}>{s.label}</span>
            <span className={cn(styles.tileValue, s.danger && styles.danger)}>
              <Icon size={20} aria-hidden="true" />
              {s.value}
            </span>
          </>
        );
        const target = s.tab;
        return (
          <li key={s.key} className={styles.tile}>
            {target && s.count > 0 ? (
              <button type="button" className={styles.tileButton} aria-pressed={tab === target} onClick={() => onTab(target)}>
                {body}
              </button>
            ) : (
              <div className={styles.tileBody}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
