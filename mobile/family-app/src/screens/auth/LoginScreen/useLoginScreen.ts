import { useState } from 'react';

import { DEMO_ACCOUNTS } from '@/dev/demoAccounts';
import { useRequestOtpMutation } from '@/redux/api/auth/authApi';
import { API_MODE } from '@/utils/Constants';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { showComingSoon } from '@/utils/showComingSoon';

import type { LoginScreenProps } from './types';
import { validateMobile } from './validation';

export const useLoginScreen = ({ navigation }: LoginScreenProps) => {
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [demoMobile, setDemoMobile] = useState<string | null>(null);
  const [requestOtp, { isLoading }] = useRequestOtpMutation();

  const sendOtp = async (number: string) => {
    try {
      const result = await requestOtp({ mobile: number }).unwrap();
      navigation.navigate('Otp', { mobile: number, maskedMobile: result.maskedMobile, demoCode: result.demoCode });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  };

  const onChangeMobile = (value: string) => {
    setMobile(value.replace(/\D/g, ''));
    setError(null);
  };

  const onSubmit = async () => {
    const validationError = validateMobile(mobile);
    if (validationError) {
      setError(validationError);
      return;
    }
    await sendOtp(mobile);
  };

  const onUseDemo = async (number: string) => {
    setMobile(number);
    setError(null);
    setDemoMobile(number);
    await sendOtp(number);
    setDemoMobile(null);
  };

  const onOpenTerms = () => showComingSoon('Terms');
  const onOpenPrivacy = () => showComingSoon('Privacy Policy');

  return {
    mobile,
    error,
    isLoading: isLoading && demoMobile === null,
    demoAccounts: API_MODE === 'mock' ? DEMO_ACCOUNTS : [],
    demoMobile,
    onChangeMobile,
    onSubmit,
    onUseDemo,
    onOpenTerms,
    onOpenPrivacy,
  };
};
