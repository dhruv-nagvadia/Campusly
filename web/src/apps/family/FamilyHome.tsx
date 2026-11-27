import type { SessionDto, WorkspaceDto } from '@/api/dto/auth';
import { Masonry } from '@/components/ui';
import { RoleHomeCards } from '@/features/home/RoleHomeCards';
import { AllScreensButton, AppHero, QuickGrid } from '../shared/AppHomeParts';

/**
 * Campusly Family Home (parent or student): greeting, shortcuts, then the family's cards (fees due, homework,
 * unread circulars, calendar, chat, notes), the same cards and data as the web Home.
 */
export function FamilyHome({ session, workspace }: { session: SessionDto; workspace: WorkspaceDto }) {
  return (
    <>
      <AppHero session={session} workspace={workspace} />
      <QuickGrid workspace={workspace} />
      <Masonry>
        <RoleHomeCards workspace={workspace} principal={false} />
      </Masonry>
      <AllScreensButton />
    </>
  );
}
