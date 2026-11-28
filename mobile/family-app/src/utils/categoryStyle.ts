import type { IconName, ToneName } from '@/utils/types';

const CATEGORY: Record<string, { icon: IconName; tone: ToneName }> = {
  event: { icon: 'sparkles-outline', tone: 'purple' },
  notice: { icon: 'megaphone-outline', tone: 'info' },
  holiday: { icon: 'sunny-outline', tone: 'warning' },
  fees: { icon: 'receipt-outline', tone: 'neutral' },
  exam: { icon: 'document-text-outline', tone: 'danger' },
  transport: { icon: 'bus-outline', tone: 'success' },
  meeting: { icon: 'people-outline', tone: 'info' },
  sports: { icon: 'trophy-outline', tone: 'success' },
};

/** Icon and colour for a circular or calendar category. */
export const categoryStyle = (category: string): { icon: IconName; tone: ToneName } =>
  CATEGORY[category] ?? { icon: 'notifications-outline', tone: 'neutral' };
