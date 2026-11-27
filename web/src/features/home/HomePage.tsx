import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { isPlanned, navFor } from '@/app/navigation';
import { CalendarDays, Rocket, Sparkles } from 'lucide-react';
import { Card, Masonry, PageHeader } from '@/components/ui';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import { SchoolSummaryCard } from '@/features/schools/parts/SchoolSummaryCard';
import { TrustHomePage } from '@/features/trust/pages/TrustHomePage';
import { useDocumentTitle } from '@/lib/hooks';
import { greeting, longDate } from './greeting';
import { RoleHomeCards } from './RoleHomeCards';
import { AppHomePage } from '@/apps/shared/AppHomePage';
import { PrincipalCards, PrincipalOverview } from './PrincipalOverview';
import styles from './home.module.css';

/**
 * Landing page of every school role: the role's Home cards, then what its menu will get next
 * ("Coming soon", no flow numbers: this page is shown to schools).
 */
export function HomePage() {
  useDocumentTitle('Home');
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  const appMode = useAppSelector((s) => s.ui.appMode);

  const comingSoon = useMemo(
    () => [
      ...new Set(navFor(workspace).flatMap((g) => g.items.filter(isPlanned).map((i) => i.label))),
    ],
    [workspace],
  );

  if (!session || !workspace) return null;
  // A phone app is open (src/apps): its own Home.
  if (appMode) return <AppHomePage mode={appMode} />;
  // Trust workspaces have their own home (flow 3, screen 12).
  if (workspace.kind === 'trust') return <TrustHomePage />;
  const first = session.user.name.split(' ')[0];
  const principal = workspace.roleKey === 'principal' && !!workspace.school;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${first}`}
        subtitle={`${workspace.school?.name ?? workspace.organization.name} · ${workspace.roleLabel}`}
        actions={
          <span className={styles.date}>
            <CalendarDays size={18} aria-hidden="true" />
            {longDate()}
          </span>
        }
      />
      {principal && workspace.school && <PrincipalOverview schoolId={workspace.school.id} />}
      <Masonry>
        {principal && workspace.school && <PrincipalCards schoolId={workspace.school.id} />}
        {principal && workspace.school && <SchoolSummaryCard schoolId={workspace.school.id} hideWhenLive />}
        <RoleHomeCards workspace={workspace} principal={principal} />
        {comingSoon.length > 0 && (
          <Card icon={Rocket} title="Coming soon">
            <ul className={styles.chips}>
              {comingSoon.map((label) => (
                <li key={label}>
                  <Sparkles size={14} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Masonry>
      <p className={styles.note}>
        See <Link to="/profile">My profile</Link> or <Link to="/devices">Devices</Link> for your
        account.
      </p>
    </>
  );
}
