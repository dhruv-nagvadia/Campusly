import type { PaymentMode } from '@/redux/api/collection/types';
import type { IconName, ToneName } from '@/utils/types';

export const MODE_STYLE: Record<PaymentMode, { label: string; icon: IconName; tone: ToneName }> = {
  cash: { label: 'Cash', icon: 'cash-outline', tone: 'success' },
  upi: { label: 'UPI', icon: 'phone-portrait-outline', tone: 'info' },
  cheque: { label: 'Cheque', icon: 'document-text-outline', tone: 'purple' },
  card: { label: 'Card', icon: 'card-outline', tone: 'warning' },
};
