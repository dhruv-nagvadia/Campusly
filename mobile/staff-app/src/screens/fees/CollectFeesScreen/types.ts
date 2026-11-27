import type { RouteProp } from '@react-navigation/native';

import type { MainTabParamList } from '@/navigation/types';
import type { PaymentMode } from '@/redux/api/collection/types';
import type { IconName, ToneName } from '@/utils/types';

export type CollectFeesRoute = RouteProp<MainTabParamList, 'CollectFees'>;

export interface ModeOption {
  key: PaymentMode;
  label: string;
  icon: IconName;
  /** Label of the reference field; null for cash. */
  referenceLabel: string | null;
}

export interface DueRow {
  id: string;
  title: string;
  meta: string;
  amount: string;
  statusLabel: string;
  tone: ToneName;
  selected: boolean;
}

export interface StudentResultRow {
  id: string;
  name: string;
  initials: string;
  meta: string;
}
