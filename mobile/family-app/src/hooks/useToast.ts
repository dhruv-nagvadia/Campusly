import { useCallback } from 'react';

import { useAppDispatch } from '@/redux/hooks';
import { toastShown } from '@/redux/slices/ui/uiSlice';
import type { ToneName } from '@/utils/types';

/** Show a short message at the top of the screen: toast('Payment received'). */
export const useToast = () => {
  const dispatch = useAppDispatch();
  return useCallback(
    (message: string, tone: ToneName = 'success') => dispatch(toastShown({ message, tone })),
    [dispatch],
  );
};
