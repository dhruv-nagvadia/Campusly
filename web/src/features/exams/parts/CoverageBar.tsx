import type { BandLike } from '@/domain/examGrading';
import { cn } from '@/lib/cn';
import { coverageSegments } from './gradingDraft';
import styles from '../grading.module.css';

/** a4: the percents 0 to 100 as a bar. A band is one segment, a gap shows in the danger colour and an overlap in the warning colour. The sentences under the editor say the same in words. */
export function CoverageBar({ bands, passMark }: { bands: readonly BandLike[]; passMark: number | null }) {
  const segs = coverageSegments(bands, passMark);
  const text = segs.map((s) => `${s.kind === 'gap' ? 'No band' : s.kind === 'overlap' ? `Overlap ${s.label}` : s.label} ${s.from} to ${s.to}`).join(', ');
  return (
    <div>
      <div className={styles.bar} role="img" aria-label={`Coverage of 0 to 100 percent: ${text}`}>
        {segs.map((s) => (
          <span
            key={`${s.from}-${s.kind}-${s.label}`}
            className={cn(styles.seg, s.kind === 'gap' && styles.segGap, s.kind === 'overlap' && styles.segOverlap, s.kind === 'band' && s.belowPass && styles.segBelow)}
            style={{ left: `${s.from}%`, width: `${s.to - s.from + 1}%` }}
            title={s.kind === 'gap' ? `No band covers ${s.from} to ${s.to}` : s.label}
          >
            {s.kind === 'gap' ? '' : s.to - s.from >= 5 ? s.label : ''}
          </span>
        ))}
      </div>
      <div className={styles.barScale} aria-hidden="true">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </div>
  );
}
