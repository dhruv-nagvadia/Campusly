import { Navigate } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { flowLabel } from '@/app/flows';
import { isPlanned, navFor } from '@/app/navigation';
import { Alert, Card, PageHeader } from '@/components/ui';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../home/home.module.css';

/** Landing page of the platform console until its dashboard is built (platform console flows). */
export function ConsoleHomePage() {
  useDocumentTitle('Platform console');
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  if (!session) return <Navigate to="/console/sign-in" replace />;

  const planned = navFor(workspace).flatMap((g) => g.items.filter(isPlanned));

  return (
    <>
      <PageHeader title={`Welcome, ${session.user.name.split(' ')[0]}`} subtitle="Platform console" />
      <Alert tone="info">You are signed in with both steps done. Console screens are built in the platform console flows.</Alert>
      <div className={styles.grid}>
        <Card title="Planned console screens">
          <ul className={styles.items}>
            {planned.map((i) => (
              <li key={i.to}>
                {i.label}
                {i.flow ? ` · ${flowLabel(i.flow)}` : ''}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
