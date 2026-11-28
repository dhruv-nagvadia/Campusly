import { useEffect, useState } from 'react';

import type { PaymentMethod } from '@/redux/api/fees/types';

export const usePaymentSheet = (visible: boolean) => {
  const [method, setMethod] = useState<PaymentMethod>('upi');
  useEffect(() => {
    if (visible) setMethod('upi');
  }, [visible]);
  return { method, setMethod };
};
