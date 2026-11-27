import type { WorkspaceDto } from '@/api/dto/auth';
import type { AppMode } from '@/features/ui/uiSlice';

/**
 * The two demo phone apps. They are not separate code bases: the same pages, data and sign-in as the web app,
 * shown in a phone shell (src/apps/shared/AppFrame) with bottom tabs. Opened from /app/family and /app/staff.
 */
export interface AppInfo {
  mode: AppMode;
  name: string;
  /** Who it is for, one line. */
  audience: string;
  entry: string;
}

export const APPS: Record<AppMode, AppInfo> = {
  family: { mode: 'family', name: 'Campusly Family', audience: 'For parents and students', entry: '/app/family' },
  staff: { mode: 'staff', name: 'Campusly Staff', audience: 'For teachers, office staff, drivers and school leaders', entry: '/app/staff' },
};

/** The app a workspace belongs to: parents and students use Family, school staff use Staff; Trust and console have none. */
export function appFor(workspace: WorkspaceDto | null | undefined): AppMode | null {
  if (!workspace) return null;
  if (workspace.kind === 'parent' || workspace.kind === 'student') return 'family';
  if (workspace.kind === 'school') return 'staff';
  return null;
}

/** True when the page is the phone app drawn inside the laptop preview frame (an iframe of the same app). */
export function insideFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}
