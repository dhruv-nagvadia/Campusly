import type { PaymentMode } from '@/redux/api/collection/types';
import type { IconName, ToneName } from '@/utils/types';

export interface ModeRow {
  mode: PaymentMode;
  label: string;
  amount: string;
  count: string;
  ratio: number;
  icon: IconName;
  tone: ToneName;
}

export interface DayBar {
  day: string;
  amount: string;
  ratio: number;
  today: boolean;
}

export interface ReceiptRow {
  id: string;
  number: string;
  who: string;
  amount: string;
  time: string;
  icon: IconName;
  tone: ToneName;
}
