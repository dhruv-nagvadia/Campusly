import { cn } from '@/lib/cn';
import styles from './Skeleton.module.css';

/** Loading placeholder block. Size it with the `className` of the parent layout. */
export function Skeleton({ className, lines = 1 }: { className?: string; lines?: number }) {
  return (
    <div className={cn(styles.wrap, className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={styles.line} />
      ))}
    </div>
  );
}
