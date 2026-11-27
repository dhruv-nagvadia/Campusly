import type { GradingSchemeDto } from '@/api/dto/exams';
import { Badge } from '@/components/ui';
import { bandBelowPass } from '@/domain/examGrading';
import { GRADING_TYPE_LABELS, SETUP_STATUS_LABELS } from '@/domain/exams';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { SETUP_TONE } from '../examsUi';
import styles from '../grading.module.css';
import page from '../exams.module.css';

/** a4: the scales of the year as cards. Choosing one opens the editor (`?scheme=`). */
export function ScaleCards({ schemes, selectedId, onPick }: { schemes: GradingSchemeDto[]; selectedId: string | null; onPick: (id: string) => void }) {
  return (
    <ul className={styles.cards} aria-label="Grading scales">
      {schemes.map((s) => (
        <li key={s.id}>
          <button type="button" className={cn(styles.scaleCard, selectedId === s.id && styles.scaleOn)} aria-current={selectedId === s.id ? 'true' : undefined} onClick={() => onPick(s.id)}>
            <span className={page.tags}>
              <span className={styles.scaleName}>{s.name}</span>
            </span>
            <span className={page.tags}>
              <Badge tone="neutral">{GRADING_TYPE_LABELS[s.type]}</Badge>
              <span title={s.status === 'ready' && s.readyBy && s.readyAt ? `Marked Ready by ${s.readyBy}, ${formatDateTime(s.readyAt)}` : undefined}>
                <Badge tone={SETUP_TONE[s.status]}>{SETUP_STATUS_LABELS[s.status]}</Badge>
              </span>
              {s.inUse && <Badge tone="info">In use</Badge>}
              {s.problems.length > 0 && <Badge tone="danger">{`${s.problems.length} ${s.problems.length === 1 ? 'problem' : 'problems'}`}</Badge>}
              <span className={page.small}>{`Version ${s.version}`}</span>
            </span>
            {s.bands.length > 0 && (
              <ul className={styles.strip} aria-label="Grades">
                {s.bands.map((b) => (
                  <li key={b.label} className={cn(styles.chip, bandBelowPass(b, s.passMark) && styles.chipBelow)}>
                    {b.label}
                    {bandBelowPass(b, s.passMark) && <span className="sr-only"> (below pass)</span>}
                  </li>
                ))}
              </ul>
            )}
            <span className={page.small}>{s.passMark === null ? 'This scale never fails a student.' : `Pass mark ${s.passMark}`}</span>
            <span className={page.small}>{s.groups.length > 0 ? s.groups.map((g) => g.name).join(', ') : 'Not attached to any group'}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
