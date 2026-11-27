import { useAppSelector } from '@/app/hooks';
import { capabilitiesFor } from '@/domain/access';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';

/** The Trust workspace the person is in and what their access level lets them do. */
export function useTrust() {
  const workspace = useAppSelector(selectActiveWorkspace);
  return {
    trustName: workspace?.organization.name ?? '',
    level: workspace?.level ?? 'View only',
    caps: capabilitiesFor(workspace?.level),
  };
}
