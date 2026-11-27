import { BellRing, CalendarCheck, IndianRupee, LayoutGrid, MapPin, Moon, ShieldCheck, Sun, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { themeSet } from '@/features/ui/uiSlice';
import { IconButton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useMediaQuery } from '@/lib/hooks';
import { APPS, insideFrame } from '@/apps/shared/appMode';
import { PhoneStage } from '@/apps/shared/PhoneStage';
import { Logo } from './Logo';
import styles from './AuthLayout.module.css';

const POINTS: { icon: LucideIcon; title: string }[] = [
  { icon: LayoutGrid, title: 'Everything in one place' },
  { icon: MapPin, title: 'Built for Indian schools' },
  { icon: ShieldCheck, title: 'Secure and easy to use' },
];

/** The preview on the brand panel: the shapes of the Home dashboard (icon tiles, cards, a list), no real numbers. */
const PREVIEW_STATS: { icon: LucideIcon; label: string; tone: string }[] = [
  { icon: Users, label: 'Students', tone: 'accent' },
  { icon: CalendarCheck, label: 'Attendance', tone: 'success' },
  { icon: IndianRupee, label: 'Fees', tone: 'warning' },
];

interface AuthLayoutProps {
  children: ReactNode;
  /** Console sign-in uses a different headline. */
  variant?: 'school' | 'console';
}

/** Two-column sign-in layout: brand panel with a preview of the app (from 1024) and the sign-in card. */
export function AuthLayout({ children, variant = 'school' }: AuthLayoutProps) {
  const console_ = variant === 'console';
  const theme = useAppSelector((s) => s.ui.theme);
  const appMode = useAppSelector((s) => s.ui.appMode);
  const wide = useMediaQuery('(min-width: 640px)');
  const dispatch = useAppDispatch();
  // A phone app on a laptop: sign in inside the phone frame.
  if (appMode && wide && !insideFrame()) return <PhoneStage mode={appMode} />;
  return (
    <div className={styles.page}>
      <aside className={styles.brand}>
        <span className={styles.pattern} aria-hidden="true" />
        <Logo size="lg" inverse />
        <div className={styles.pitch}>
          <span className={styles.eyebrow}>{console_ ? 'Platform console' : 'School ERP for Indian schools'}</span>
          <h2 className={styles.headline}>{console_ ? 'Campusly platform console' : 'Your school, beautifully organized.'}</h2>
          <p className={styles.sub}>{console_ ? 'For the Campusly team. Every sign-in needs a second step.' : 'One place for the office, teachers, parents and the Trust to run the school day.'}</p>
          {!console_ && <Preview />}
          {!console_ && (
            <ul className={styles.points}>
              {POINTS.map(({ icon: Icon, title }) => (
                <li key={title}>
                  <Icon size={16} aria-hidden="true" />
                  {title}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
      <main className={styles.panel}>
        <div className={styles.panelTop}>
          <span className={styles.mobileLogo}>
            <Logo />
          </span>
          <IconButton
            label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            icon={theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            onClick={() => dispatch(themeSet(theme === 'dark' ? 'light' : 'dark'))}
          />
        </div>
        <div className={styles.center}>
          {appMode ? (
            <p className={styles.mobileTagline}>
              <strong>{APPS[appMode].name}</strong>
              <br />
              {APPS[appMode].audience}
            </p>
          ) : (
            !console_ && <p className={styles.mobileTagline}>Your school, beautifully organized.</p>
          )}
          <div className={styles.card}>{children}</div>
          <div className={styles.legal}>
            <span className={styles.secure}>
              <ShieldCheck size={16} aria-hidden="true" />
              Secure sign-in with a one-time code
            </span>
            <Link to="/privacy-notice">Privacy notice</Link>
          </div>
        </div>
      </main>
    </div>
  );
}

function Preview() {
  return (
    <div className={styles.preview} aria-hidden="true">
      <div className={styles.previewSide}>
        <span className={styles.previewLogo} />
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={cn(styles.previewNav, i === 0 && styles.previewNavOn)} />
        ))}
      </div>
      <div className={styles.previewMain}>
        <span className={styles.previewTitle} />
        <div className={styles.previewStats}>
          {PREVIEW_STATS.map(({ icon: Icon, label, tone }) => (
            <div key={label} className={styles.previewStat}>
              <span className={cn(styles.previewIcon, styles[tone])}>
                <Icon size={16} />
              </span>
              <span className={styles.previewLabel}>{label}</span>
              <span className={styles.previewValue} />
            </div>
          ))}
        </div>
        <div className={styles.previewCard}>
          <span className={styles.previewCardHead}>
            <span className={cn(styles.previewIcon, styles.warning)}>
              <BellRing size={16} />
            </span>
            Waiting for you
          </span>
          {[0, 1, 2].map((i) => (
            <span key={i} className={styles.previewRow}>
              <span className={styles.previewDot} />
              <span className={styles.previewLine} />
              <span className={styles.previewChip} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
