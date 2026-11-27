import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './EmptyState.module.css';

interface EmptyStateProps {
  icon?: LucideIcon;
  /** Big text instead of an icon, e.g. "404". */
  mark?: string;
  title: string;
  children?: ReactNode;
  /** Buttons or links under the text. */
  actions?: ReactNode;
  tone?: 'neutral' | 'warning' | 'danger';
  className?: string;
}

/** Used for empty lists, pause states (suspended, locked, expired) and 404. One next step, never a dead end. */
export function EmptyState({ icon: Icon, mark, title, children, actions, tone = 'neutral', className }: EmptyStateProps) {
  return (
    <div className={cn(styles.empty, className)}>
      {mark ? (
        <div className={styles.mark} aria-hidden="true">
          {mark}
        </div>
      ) : Icon ? (
        <div className={cn(styles.icon, styles[tone])}>
          <Icon size={28} aria-hidden="true" />
        </div>
      ) : null}
      <h2 className={styles.title}>{title}</h2>
      {children && <div className={styles.text}>{children}</div>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
