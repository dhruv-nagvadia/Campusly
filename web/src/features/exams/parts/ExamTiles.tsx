import type { ExamStatus } from '@/domain/exams';
import { EXAM_STATUS_LABELS } from '@/domain/exams';
import type { ExamStripStepDto, ExamTilesDto } from '@/api/dto/exams';
import { cn } from '@/lib/cn';
import { plural } from '../examsUi';
import styles from '../examList.module.css';

const TILES: { key: ExamStatus; field: keyof Omit<ExamTilesDto, 'total'> }[] = [
  { key: 'planned', field: 'planned' },
  { key: 'scheduled', field: 'scheduled' },
  { key: 'marks_entry', field: 'marksEntry' },
  { key: 'locked', field: 'locked' },
  { key: 'published', field: 'published' },
];

/** a1: the five status counts. Each one is a button that filters the table; pressing the active one clears the filter. */
export function ExamTiles({ tiles, active, onPick }: { tiles: ExamTilesDto; active: ExamStatus | undefined; onPick: (s: ExamStatus | undefined) => void }) {
  return (
    <ul className={styles.tiles} aria-label="Exams by status">
      {TILES.map((t) => {
        const n = tiles[t.field];
        const on = active === t.key;
        return (
          <li key={t.key}>
            <button type="button" className={cn(styles.tile, on && styles.tileOn)} aria-pressed={on} aria-label={`${EXAM_STATUS_LABELS[t.key]}, ${plural(n, 'exam')}`} onClick={() => onPick(on ? undefined : t.key)}>
              <span className={styles.tileNumber}>{n}</span>
              <span className={styles.tileLabel}>{EXAM_STATUS_LABELS[t.key]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** a1: the order of work (decorative, not buttons). "Set up exams" is current; the rest say they come in a later part. */
export function ExamStrip({ steps }: { steps: ExamStripStepDto[] }) {
  return (
    <ol className={styles.strip} aria-label="Order of work">
      {steps.map((s) => (
        <li key={s.key} className={cn(styles.step, s.state === 'current' && styles.stepCurrent, s.state === 'done' && styles.stepDone)} aria-current={s.state === 'current' ? 'step' : undefined}>
          <span className={styles.stepLabel}>{s.label}</span>
          {s.text && <span className={styles.stepText}>{s.text}</span>}
        </li>
      ))}
    </ol>
  );
}
