import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import styles from './public.module.css';

interface PublicShellProps {
  /** The school name, once it is known. */
  school?: string | undefined;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}

/**
 * Frame of the four parent pages of Flow 10 (enquiry, registration, documents, offer). A parent has no account:
 * the page is open, phone first, one narrow column, with the school name on top and the privacy notice below.
 */
export function PublicShell({ school, title, subtitle, children }: PublicShellProps) {
  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <Logo />
        {school && <span className={styles.school}>{school}</span>}
      </header>
      <main className={styles.card}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        {children}
      </main>
      <footer className={styles.foot}>
        <Link to="/privacy-notice">Privacy notice</Link>
      </footer>
    </div>
  );
}
