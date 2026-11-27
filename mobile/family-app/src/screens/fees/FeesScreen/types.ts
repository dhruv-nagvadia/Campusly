import type { IconName, ToneName } from '@/utils/types';

export interface InstalmentRow {
  id: string;
  title: string;
  meta: string;
  amount: string;
  statusLabel: string;
  tone: ToneName;
  icon: IconName;
}

export interface ReceiptRow {
  id: string;
  number: string;
  meta: string;
}

export interface StatusStyle {
  label: string;
  tone: ToneName;
  icon: IconName;
}
