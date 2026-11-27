import { Navigate } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { Avatar, Badge, ButtonLink, Card, PageHeader, TextField } from '@/components/ui';
import { selectSession } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import styles from './account.module.css';

/** Flow 1, screen 20 (account menu): My profile. Read-only; changes go through the school or the owner. */
export function ProfilePage() {
  useDocumentTitle('My profile');
  const session = useAppSelector(selectSession);
  if (!session) return <Navigate to="/sign-in" replace />;
  const { user, workspaces, activeWorkspaceId } = session;

  return (
    <>
      <PageHeader title="My profile" subtitle="Your sign-in details and the places you work." actions={<ButtonLink variant="secondary" to="/devices">Devices</ButtonLink>} />
      <div className={styles.profile}>
        <Card>
          <div className={styles.head}>
            <Avatar name={user.name} size="lg" />
            <div className={styles.headText}>
              <strong>{user.name}</strong>
              <span className={styles.muted}>{user.mobileMasked}</span>
            </div>
          </div>
        </Card>
        <Card title="Sign-in details">
          <div className={styles.list}>
            <TextField label="Name" value={user.name} readOnly disabled helper="Ask your school office to change your name." />
            <TextField label="Mobile number" value={user.mobileMasked} readOnly disabled helper="Your mobile number is how you sign in. Ask your school office to change it." />
            {user.email && <TextField label="Email" value={user.email} readOnly disabled />}
            <TextField label="Language" value="English" readOnly disabled helper="More languages are planned." />
          </div>
        </Card>
        <Card title="Workspaces">
          <ul className={styles.list}>
            {workspaces.map((w) => (
              <li key={w.id} className={styles.item}>
                <span className={styles.itemText}>
                  <strong>{w.school?.name ?? w.organization.name}</strong>
                  <span className={styles.muted}>{w.level ? `${w.roleLabel} · ${w.level}` : w.roleLabel}</span>
                </span>
                {w.status === 'paused' ? <Badge tone="warning">Paused</Badge> : w.id === activeWorkspaceId ? <Badge tone="accent">Current</Badge> : null}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
