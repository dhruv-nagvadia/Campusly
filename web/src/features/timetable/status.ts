import type { TimetableStatus } from '@/api/dto/timetable';
import type { BadgeTone } from '@/components/ui';

export const STATUS_LABEL: Record<TimetableStatus, string> = { empty: 'Not started', draft: 'Draft', published: 'Published', changes: 'Changes not published', locked: 'Locked' };
export const STATUS_TONE: Record<TimetableStatus, BadgeTone> = { empty: 'neutral', draft: 'warning', published: 'success', changes: 'warning', locked: 'neutral' };
