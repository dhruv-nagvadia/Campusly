import { cn } from '@/lib/cn';
import styles from './Logo.module.css';

interface LogoProps {
  size?: 'md' | 'lg';
  showWordmark?: boolean;
  /** For use on the accent-coloured brand panel. */
  inverse?: boolean;
}

/** Campusly mark + wordmark. Colours come from tokens, so it follows the theme. */
export function Logo({ size = 'md', showWordmark = true, inverse }: LogoProps) {
  return (
    <span className={cn(styles.logo, styles[size], inverse && styles.inverse)}>
      <svg className={styles.mark} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="currentColor" />
        <path className={styles.stroke} d="M21.5 11.2a7 7 0 1 0 0 9.6" fill="none" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {showWordmark && <span className={styles.wordmark}>Campusly</span>}
    </span>
  );
}
