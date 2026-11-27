import { ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type { CardTone } from './Card';
import { Skeleton } from './Skeleton';
import styles from './StatCard.module.css';

interface StatCardProps {
  label: string;
  /** The big number, already formatted ("538", "95.3%", "₹ 1,24,500"). */
  value: ReactNode;
  icon?: LucideIcon;
  /** Colour of the icon tile. */
  tone?: CardTone;
  /** One short line under the value ("25 of 28 divisions marked"). */
  context?: ReactNode;
  /** Makes the whole card a link to the screen behind the number. */
  to?: string;
  /** Makes the whole card a toggle button (a filter); `selected` shows it is on. */
  onClick?: () => void;
  selected?: boolean;
  loading?: boolean;
  /** Shown instead of the value when the number could not be loaded. */
  error?: string;
}

/** Key number on a dashboard: icon tile, label, large tabular value, one line of context and an arrow when it opens a page. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'accent',
  context,
  to,
  onClick,
  selected,
  loading,
  error,
}: StatCardProps) {
  const body = (
    <>
      {Icon && (
        <span className={cn(styles.icon, styles[tone])} aria-hidden="true">
          <Icon size={22} />
        </span>
      )}
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {loading ? (
          <Skeleton lines={2} />
        ) : error ? (
          <span className={styles.error}>{error}</span>
        ) : (
          <>
            <span className={cn(styles.value, 'tabular')}>{value}</span>
            {context && <span className={styles.context}>{context}</span>}
          </>
        )}
      </span>
      {(to || onClick) && !loading && (
        <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />
      )}
    </>
  );
  if (to && !loading)
    return (
      <Link to={to} className={cn(styles.card, styles.link)}>
        {body}
      </Link>
    );
  if (onClick && !loading)
    return (
      <button
        type="button"
        className={cn(styles.card, styles.link, styles.button, selected && styles.selected)}
        onClick={onClick}
        aria-pressed={!!selected}
      >
        {body}
      </button>
    );
  return <div className={styles.card}>{body}</div>;
}
