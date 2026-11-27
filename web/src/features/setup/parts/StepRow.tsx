import { AlertTriangle, CheckCircle2, Circle, Lock } from 'lucide-react';
import type { SetupStepDto } from '@/api/dto/setup';
import { Badge, ButtonLink } from '@/components/ui';
import { cn } from '@/lib/cn';
import styles from '../setup.module.css';

/** One of the ten steps: number, name, the live fact, and one button (or the reason it is locked). */
export function StepRow({ step, isNext }: { step: SetupStepDto; isNext: boolean }) {
  const done = step.status === 'done';
  const locked = step.status === 'locked';
  const Mark = done ? CheckCircle2 : step.attention ? AlertTriangle : locked ? Lock : Circle;
  const label = locked ? 'Open' : step.action;
  const variant = done || locked ? 'ghost' : step.action === 'Fix' ? 'secondary' : isNext ? 'primary' : 'secondary';
  return (
    <li className={cn(styles.step, done && styles.done, step.attention && !done && styles.attention)}>
      <span className={styles.mark}>
        <Mark size={22} aria-hidden="true" />
      </span>
      <div className={styles.text}>
        <span className={styles.title}>
          <span className={styles.number}>{step.number}.</span>
          {step.title}
          {done && <Badge tone="success">Done</Badge>}
          {!done && !locked && step.attention && <Badge tone="warning">Needs a fix</Badge>}
          {!done && !locked && !step.attention && isNext && <Badge tone="accent">Next</Badge>}
          {locked && <Badge tone="neutral">Locked</Badge>}
        </span>
        <span className={styles.muted}>{step.fact}</span>
        {locked && step.lockedReason && <span className={styles.lockText}>{step.lockedReason}</span>}
      </div>
      <div className={styles.action}>
        {/* A locked step still opens, to the screen that says what to finish first (screen 5). */}
        <ButtonLink to={step.to} size="sm" variant={variant} aria-label={`${label} ${step.title}`}>
          {label}
        </ButtonLink>
      </div>
    </li>
  );
}
