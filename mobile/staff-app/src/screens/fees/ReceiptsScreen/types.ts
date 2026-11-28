import type { PaymentMode } from '@/redux/api/collection/types';
import type { IconName, ToneName } from '@/utils/types';

export type ModeFilter = 'all' | PaymentMode;

export interface ReceiptListRow {
  id: string;
  number: string;
  who: string;
  meta: string;
  amount: string;
  icon: IconName;
  tone: ToneName;
}
