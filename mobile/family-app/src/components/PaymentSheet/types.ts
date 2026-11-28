import type { PaymentMethod } from '@/redux/api/fees/types';
import type { IconName } from '@/utils/types';

export interface PaymentOption {
  key: PaymentMethod;
  label: string;
  detail: string;
  icon: IconName;
}

export interface PaymentSheetProps {
  visible: boolean;
  amount: string;
  forWhat: string;
  processing: boolean;
  onPay: (method: PaymentMethod) => void;
  onClose: () => void;
}
