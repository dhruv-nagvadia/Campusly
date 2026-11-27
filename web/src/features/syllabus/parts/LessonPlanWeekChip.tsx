import { AlertTriangle, CalendarOff, CheckCircle2, Clock, FileEdit, Plane, Send, Undo2, type LucideIcon } from 'lucide-react';
import type { LessonPlanWeekState } from '@/api/dto/syllabus';
import { Badge } from '@/components/ui';
import { WEEK_STATE_LABEL, WEEK_STATE_TONE } from '../lessonPlanUi';

const ICON: Record<LessonPlanWeekState, LucideIcon> = {
  waiting: Clock,
  draft: FileEdit,
  submitted: Send,
  approved: CheckCircle2,
  returned: Undo2,
  not_submitted: AlertTriangle,
  on_leave: Plane,
  not_required: CalendarOff,
  no_school: CalendarOff,
};

/** The state of a week's lesson plan in words with an icon, so colour is never the only signal. */
export function LessonPlanWeekChip({ state }: { state: LessonPlanWeekState }) {
  const Icon = ICON[state];
  return (
    <Badge tone={WEEK_STATE_TONE[state]}>
      <Icon size={12} aria-hidden="true" /> {WEEK_STATE_LABEL[state]}
    </Badge>
  );
}

/** "Late" flag that sits next to the state of a plan first sent after the due time. */
export function LessonPlanLateBadge() {
  return (
    <Badge tone="warning">
      <Clock size={12} aria-hidden="true" /> Late
    </Badge>
  );
}
