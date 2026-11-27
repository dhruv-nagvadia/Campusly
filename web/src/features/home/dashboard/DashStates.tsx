import { CircleAlert, CircleCheck, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui';
import styles from './dashboard.module.css';

/** A dashboard card whose read failed: one line and Try again. The rest of Home keeps working. */
export function Failed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className={styles.state}>
      <CircleAlert size={20} aria-hidden="true" className={styles.stateDanger} />
      <div className={styles.stack}>
        <p>
          <strong>{`Couldn't load ${what.toLowerCase()}`}</strong>
        </p>
        <p className={styles.muted}>Something went wrong while loading. Please try again.</p>
        <div>
          <Button size="sm" variant="secondary" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={onRetry}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Nothing waiting: a calm confirmation instead of an empty box. */
export function CaughtUp({ text }: { text: string }) {
  return (
    <div className={styles.state}>
      <CircleCheck size={20} aria-hidden="true" className={styles.stateSuccess} />
      <div className={styles.stack}>
        <p>
          <strong>{"You're all caught up"}</strong>
        </p>
        <p className={styles.muted}>{text}</p>
      </div>
    </div>
  );
}
