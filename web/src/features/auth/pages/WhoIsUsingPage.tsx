import { ChevronRight, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useChooseProfileMutation, useSignOutMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Avatar, Button, Spinner } from '@/components/ui';
import { selectSession } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import { nextAuthPath, PATHS } from '../nextStep';
import pages from './pages.module.css';

/** Flow 1, screen 16: one mobile number is a student login and a parent; pick who is using the app. */
export function WhoIsUsingPage() {
  useDocumentTitle('Who is using the app?');
  const navigate = useNavigate();
  const session = useAppSelector(selectSession);
  const [choose] = useChooseProfileMutation();
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <Navigate to={PATHS.signIn} replace />;
  const shared = session.sharedNumber;
  if (!shared) return <Navigate to={nextAuthPath(session)} replace />;

  const students = shared.profiles.filter((p) => p.kind === 'student').length;

  const pick = async (id: string) => {
    if (opening) return;
    setError(null);
    setOpening(id);
    try {
      const next = await choose({ profileId: id }).unwrap();
      navigate(nextAuthPath(next), { replace: true });
    } catch (e) {
      setOpening(null);
      setError(errorMessage(e));
    }
  };

  return (
    <AuthLayout>
      <AuthCard
        title="Who is using the app?"
        subtitle={`This number is linked to ${students > 1 ? 'two student logins' : 'a student login'} and a parent. Choose who is using the app now.`}
        footer={
          <Button
            variant="ghost"
            iconLeft={<LogOut size={16} />}
            loading={signingOut}
            onClick={async () => {
              await signOut().unwrap().catch(() => undefined);
              navigate(PATHS.signIn, { replace: true });
            }}
          >
            Sign out
          </Button>
        }
      >
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className={pages.options}>
          {shared.profiles.map((p) => (
            <li key={p.id} className={pages.stack}>
              <button type="button" className={pages.option} disabled={p.paused || (opening !== null && opening !== p.id)} aria-busy={opening === p.id} onClick={() => void pick(p.id)}>
                <Avatar name={p.name} />
                <span className={pages.optionText}>
                  <span className={pages.optionTitle}>{p.name}</span>
                  <span className={pages.optionSub}>
                    {p.subtitle}
                    {p.paused ? ' · Login paused' : ''}
                  </span>
                  {p.kind === 'parent' && <span className={pages.optionSub}>Needs your phone lock</span>}
                </span>
                <span className={pages.optionAside}>{opening === p.id ? <Spinner size="sm" label="Opening" /> : !p.paused && <ChevronRight size={18} aria-hidden="true" />}</span>
              </button>
              {p.paused && <Alert tone="warning">{p.pausedReason ?? 'Your school has paused your login. Ask your class teacher.'}</Alert>}
            </li>
          ))}
        </ul>
      </AuthCard>
    </AuthLayout>
  );
}
