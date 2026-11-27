import { useState } from 'react';

import { useVerifyOtpMutation } from '@/redux/api/auth/authApi';
import { useAppDispatch } from '@/redux/hooks';
import { signedIn } from '@/redux/slices/session/sessionSlice';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { OtpScreenProps } from './types';
import { validateOtp } from './validation';

export const useOtpScreen = ({ navigation, route }: OtpScreenProps) => {
  const { mobile, maskedMobile, demoCode } = route.params;
  const dispatch = useAppDispatch();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifyOtp, { isLoading }] = useVerifyOtpMutation();

  const onChangeCode = (value: string) => {
    setCode(value.replace(/\D/g, ''));
    setError(null);
  };

  const onSubmit = async () => {
    const validationError = validateOtp(code);
    if (validationError) {
      setError(validationError);
      return;
    }
    try {
      const session = await verifyOtp({ mobile, code }).unwrap();
      dispatch(signedIn(session));
    } catch (verifyError) {
      setError(getErrorMessage(verifyError));
    }
  };

  const onChangeNumber = () => navigation.goBack();

  const onFillCode = () => {
    setCode(demoCode);
    setError(null);
  };

  return { code, error, isLoading, maskedMobile, demoCode, onChangeCode, onSubmit, onChangeNumber, onFillCode };
};
