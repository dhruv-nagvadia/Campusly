import { ArrowLeftRight, CalendarDays, ChevronRight, LayoutGrid } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SessionDto, WorkspaceDto } from '@/api/dto/auth';
import { Alert, ButtonLink } from '@/components/ui';
import { greeting, longDate } from '@/features/home/greeting';
import type { AppMode } from '@/features/ui/uiSlice';
import { APPS, appFor } from './appMode';
import { appItems, appTabs, MORE_PATH } from './appTabs';
import styles from './app.module.css';

const QUICK_MAX = 8;

/** The top of an app Home: greeting, who and where, today's date. */
export function AppHero({ session, workspace }: { session: SessionDto; workspace: WorkspaceDto }) {
  const first = session.user.name.split(' ')[0];
  return (
    <section className={styles.hero}>
      <span className={styles.heroDate}>
        <CalendarDays size={16} aria-hidden="true" />
        {longDate()}
      </span>
      <h1 className={styles.heroTitle}>{`${greeting()}, ${first}`}</h1>
      <p className={styles.heroSub}>{`${workspace.roleLabel} · ${workspace.school?.name ?? workspace.organization.name}`}</p>
    </section>
  );
}

/** Shortcuts to the role's screens that are not already a tab, as icon tiles; "All" opens More. */
export function QuickGrid({ workspace }: { workspace: WorkspaceDto }) {
  const inTabs = new Set(appTabs(workspace).map((t) => t.to));
  const items = appItems(workspace).filter((i) => !inTabs.has(i.to));
  if (items.length === 0) return null;
  const shown = items.slice(0, items.length > QUICK_MAX ? QUICK_MAX - 1 : QUICK_MAX);
  return (
    <section aria-labelledby="quick-title" className={styles.quickWrap}>
      <h2 id="quick-title" className={styles.sectionTitle}>
        Quick actions
      </h2>
      <ul className={styles.quick}>
        {shown.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className={styles.quickItem}>
              <span className={styles.quickIcon}>
                <i.icon size={20} aria-hidden="true" />
              </span>
              <span className={styles.quickLabel}>{i.label}</span>
            </Link>
          </li>
        ))}
        {items.length > QUICK_MAX && (
          <li>
            <Link to={MORE_PATH} className={styles.quickItem}>
              <span className={styles.quickIcon}>
                <LayoutGrid size={20} aria-hidden="true" />
              </span>
              <span className={styles.quickLabel}>All</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

/** Signed in with a workspace of the other app (or a Trust): say so and offer the right app, or another account. */
export function WrongAppNotice({ mode, workspace }: { mode: AppMode; workspace: WorkspaceDto }) {
  const right = appFor(workspace);
  return (
    <Alert tone="info" title={`${APPS[mode].name} is ${APPS[mode].audience.toLowerCase()}.`}>
      <p className={styles.plain}>{`You are signed in as ${workspace.roleLabel}${workspace.school ? ` at ${workspace.school.name}` : ''}.`}</p>
      <div className={styles.row}>
        {right ? (
          <a href={APPS[right].entry} target="_top" className={styles.inlineLink}>
            <ArrowLeftRight size={16} aria-hidden="true" />
            {`Open ${APPS[right].name}`}
          </a>
        ) : (
          <a href="/app/exit" target="_top" className={styles.inlineLink}>
            Open the web app
          </a>
        )}
        <Link to={MORE_PATH} className={styles.inlineLink}>
          Switch account
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </Alert>
  );
}

/** A small "all screens" button under the Home cards. */
export function AllScreensButton() {
  return (
    <ButtonLink to={MORE_PATH} variant="secondary" fullWidth iconLeft={<LayoutGrid size={16} aria-hidden="true" />}>
      All screens
    </ButtonLink>
  );
}
