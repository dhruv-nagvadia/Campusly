import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Card.module.css';

type CardProps = Omit<ComponentProps<'section'>, 'title'> & {
  title?: ReactNode;
  /** Right-aligned content in the card header (buttons, badges). */
  actions?: ReactNode;
  padded?: boolean;
  /** Small icon tile before the title (dashboard cards). */
  icon?: LucideIcon;
  tone?: CardTone;
};

export type CardTone = 'accent' | 'info' | 'success' | 'warning' | 'danger';

/** Bordered surface. Flat design: elevation comes from the border, never a shadow. */
export function Card({ title, actions, padded = true, icon: Icon, tone = 'accent', className, children, ...rest }: CardProps) {
  return (
    <section {...rest} className={cn(styles.card, className)}>
      {(title || actions) && (
        <header className={styles.header}>
          {title && (
            <h2 className={styles.title}>
              {Icon && (
                <span className={cn(styles.iconTile, styles[tone])} aria-hidden="true">
                  <Icon size={18} />
                </span>
              )}
              {title}
            </h2>
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
        </header>
      )}
      <div className={cn(padded && styles.body)}>{children}</div>
    </section>
  );
}
