import type { SessionDto, WorkspaceDto } from '@/api/dto/auth';
import { Masonry } from '@/components/ui';
import { PrincipalCards, PrincipalOverview } from '@/features/home/PrincipalOverview';
import { RoleHomeCards } from '@/features/home/RoleHomeCards';
import { AllScreensButton, AppHero, QuickGrid } from '../shared/AppHomeParts';

/**
 * Campusly Staff Home: one app for every school role. The Principal (the "Management app") gets the key numbers and
 * the leader cards; a teacher, cashier, driver or office role gets shortcuts and the cards of the role.
 */
export function StaffHome({ session, workspace }: { session: SessionDto; workspace: WorkspaceDto }) {
  const principal = workspace.roleKey === 'principal' && !!workspace.school;
  return (
    <>
      <AppHero session={session} workspace={workspace} />
      {principal && workspace.school ? <PrincipalOverview schoolId={workspace.school.id} /> : <QuickGrid workspace={workspace} />}
      <Masonry>
        {principal && workspace.school && <PrincipalCards schoolId={workspace.school.id} />}
        <RoleHomeCards workspace={workspace} principal={principal} />
      </Masonry>
      <AllScreensButton />
    </>
  );
}
