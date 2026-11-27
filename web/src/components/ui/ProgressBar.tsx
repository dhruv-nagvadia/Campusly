import { cn } from '@/lib/cn';
import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  value: number;
  max: number;
  /** Accessible name, for example "Setup progress". */
  label: string;
  tone?: 'accent' | 'success';
}

/** Thin bar showing `value` of `max` (setup progress, upload progress). The text next to it is the caller's. */
export function ProgressBar({ value, max, label, tone = 'accent' }: ProgressBarProps) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  return (
    <div className={styles.track} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className={cn(styles.fill, styles[tone])} data-pct={pct} ref={(el) => el?.style.setProperty('--progress', `${pct}%`)} />
    </div>
  );
}
