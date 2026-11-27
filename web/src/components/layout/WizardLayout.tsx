import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Stepper } from '@/components/ui';
import { Logo } from './Logo';
import styles from './WizardLayout.module.css';

export const WIZARD_STEPS = ['Trust', 'Owner', 'Review'];

interface WizardLayoutProps {
  /** Step names. Defaults to the organization sign-up steps. */
  steps?: string[];
  /** Where the logo and the page lead to. Defaults to the sign-up start. */
  homeTo?: string;
  /** Zero-based step of the wizard. */
  step: number;
  title: string;
  subtitle?: ReactNode;
  /** Shown top right, for example the verified number. */
  who?: ReactNode;
  children: ReactNode;
}

/**
 * Full-width page without a sidebar for setup wizards (onboarding and setup screens have no menu).
 * Header with logo, progress stepper, then one centred card.
 */
export function WizardLayout({ steps = WIZARD_STEPS, homeTo = '/start', step, title, subtitle, who, children }: WizardLayoutProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link to={homeTo} aria-label="Campusly">
          <Logo />
        </Link>
        {who && <div className={styles.who}>{who}</div>}
      </header>
      <main className={styles.main}>
        <div className={styles.progress}>
          <Stepper steps={steps} current={step} />
          <p className={styles.count}>
            Step {step + 1} of {steps.length}
          </p>
        </div>
        <div className={styles.card}>
          <header className={styles.title}>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
