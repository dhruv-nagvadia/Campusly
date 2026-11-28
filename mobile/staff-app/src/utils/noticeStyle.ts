import type { NoticeCategory } from '@/redux/api/notices/types';
import type { IconName, ToneName } from '@/utils/types';

const STYLE: Record<NoticeCategory, { icon: IconName; tone: ToneName; label: string }> = {
  academic: { icon: 'school-outline', tone: 'info', label: 'Academic' },
  event: { icon: 'sparkles-outline', tone: 'purple', label: 'Event' },
  admin: { icon: 'briefcase-outline', tone: 'neutral', label: 'Office' },
  holiday: { icon: 'sunny-outline', tone: 'warning', label: 'Holiday' },
  transport: { icon: 'bus-outline', tone: 'success', label: 'Transport' },
};

export const noticeStyle = (category: NoticeCategory) => STYLE[category];
