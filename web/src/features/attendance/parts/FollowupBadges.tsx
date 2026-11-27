import type { FollowupDto } from '@/api/dto/attendanceLeave';
import { Badge, type AlertTone, type BadgeTone } from '@/components/ui';
import type { FollowupLevel } from '@/domain/attendanceLeave';

const LEVEL_TONE: Record<FollowupLevel, BadgeTone> = { 1: 'info', 2: 'warning', 3: 'danger' };

export const followupLevelTone = (level: FollowupLevel): Exclude<AlertTone, 'success'> =>
  level === 3 ? 'danger' : level === 2 ? 'warning' : 'info';

/** "Level 1", "Level 2" or "Review enrolment" (from the server). */
export function FollowupLevelBadge({
  followup,
}: {
  followup: Pick<FollowupDto, 'level' | 'levelLabel'>;
}) {
  return <Badge tone={LEVEL_TONE[followup.level]}>{followup.levelLabel}</Badge>;
}
