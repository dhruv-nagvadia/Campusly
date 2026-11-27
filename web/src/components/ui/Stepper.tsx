import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import styles from './Stepper.module.css';

interface StepperProps {
  steps: string[];
  /** Zero-based index of the current step. */
  current: number;
}

/** Horizontal progress through a wizard. Done steps show a check; the current step uses the accent fill. */
export function Stepper({ steps, current }: StepperProps) {
  return (
    <ol className={styles.list} aria-label="Progress">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className={cn(styles.step, active && styles.active, done && styles.done)} aria-current={active ? 'step' : undefined}>
            <span className={styles.dot}>{done ? <Check size={14} aria-hidden="true" /> : i + 1}</span>
            <span className={styles.label}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
