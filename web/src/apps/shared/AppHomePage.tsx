import { useAppSelector } from '@/app/hooks';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import type { AppMode } from '@/features/ui/uiSlice';
import { FamilyHome } from '../family/FamilyHome';
import { StaffHome } from '../staff/StaffHome';
import { appFor } from './appMode';
import { WrongAppNotice } from './AppHomeParts';

/** Home of a phone app (the /home route while an app is open): the app's own Home, or a note when the account belongs to the other app. */
export function AppHomePage({ mode }: { mode: AppMode }) {
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  if (!session || !workspace) return null;
  if (appFor(workspace) !== mode) return <WrongAppNotice mode={mode} workspace={workspace} />;
  return mode === 'family' ? <FamilyHome session={session} workspace={workspace} /> : <StaffHome session={session} workspace={workspace} />;
}
