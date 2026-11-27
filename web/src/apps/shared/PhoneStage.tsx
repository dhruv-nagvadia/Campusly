import { ArrowLeftRight, Monitor, Smartphone } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { THEME_KEY } from '@/app/persist';
import { Logo } from '@/components/layout/Logo';
import type { AppMode } from '@/features/ui/uiSlice';
import { APPS } from './appMode';
import styles from './PhoneStage.module.css';

/**
 * The phone apps on a laptop or a projector: the app runs in a phone-sized frame (an iframe of the same page, so
 * every screen lays itself out as on a real phone) next to a short note. The frame shares the sign-in and data.
 * Links here reload the page on purpose: this outer page must never write the store over what the phone did.
 */
export function PhoneStage({ mode }: { mode: AppMode }) {
  const { pathname, search } = useLocation();
  const app = APPS[mode];
  const other = APPS[mode === 'family' ? 'staff' : 'family'];

  // The phone changes the theme; the stage follows it without touching the store.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY && (e.newValue === 'light' || e.newValue === 'dark')) document.documentElement.dataset.theme = e.newValue;
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return (
    <div className={styles.stage}>
      <div className={styles.phone}>
        <iframe className={styles.screen} src={`${pathname}${search}`} title={`${app.name} on a phone`} />
      </div>
      <aside className={styles.note}>
        <Logo size="lg" />
        <span className={styles.eyebrow}>
          <Smartphone size={16} aria-hidden="true" />
          Demo app · sample data
        </span>
        <h1 className={styles.name}>{app.name}</h1>
        <p className={styles.audience}>{app.audience}.</p>
        <ul className={styles.tips}>
          <li>Sign in with a demo account inside the phone. Each role sees its own home and tabs.</li>
          <li>Everything is the same data as the web app: a change made here shows there too.</li>
          <li>On a real phone this page opens full screen, with no frame.</li>
        </ul>
        <div className={styles.links}>
          <a href={other.entry} className={styles.link}>
            <ArrowLeftRight size={16} aria-hidden="true" />
            Open {other.name}
          </a>
          <a href="/app/exit" className={styles.link}>
            <Monitor size={16} aria-hidden="true" />
            Back to the web app
          </a>
        </div>
      </aside>
    </div>
  );
}
