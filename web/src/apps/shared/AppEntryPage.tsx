import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { FullPageSpinner } from '@/app/guards';
import { nextAuthPath } from '@/features/auth/nextStep';
import { selectSession } from '@/features/session/sessionSlice';
import { appModeSet, type AppMode } from '@/features/ui/uiSlice';

/** Opens a phone app: remembers which one, then goes to the next sign-in step or the app's Home. */
function AppEntry({ mode }: { mode: AppMode | null }) {
  const dispatch = useAppDispatch();
  const current = useAppSelector((s) => s.ui.appMode);
  const session = useAppSelector(selectSession);
  useEffect(() => {
    if (current !== mode) dispatch(appModeSet(mode));
  }, [current, mode, dispatch]);
  if (current !== mode) return <FullPageSpinner />;
  return <Navigate to={nextAuthPath(session)} replace />;
}

/** /app/family: Campusly Family, for parents and students. */
export function FamilyAppEntryPage() {
  return <AppEntry mode="family" />;
}

/** /app/staff: Campusly Staff, for every school role. */
export function StaffAppEntryPage() {
  return <AppEntry mode="staff" />;
}

/** /app/exit: back to the web app (sidebar layout), on the same sign-in. */
export function AppExitPage() {
  return <AppEntry mode={null} />;
}
