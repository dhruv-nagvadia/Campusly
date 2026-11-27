import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import AppTextInput from '@/components/AppTextInput';
import ScreenContainer from '@/components/ScreenContainer';
import { OTP_LENGTH } from '@/utils/Constants';

import { styles } from './styles';
import type { OtpScreenProps } from './types';
import { useOtpScreen } from './useOtpScreen';

const OtpScreen = (props: OtpScreenProps) => {
  const { code, error, isLoading, maskedMobile, demoCode, onChangeCode, onSubmit, onChangeNumber, onFillCode } =
    useOtpScreen(props);

  return (
    <ScreenContainer edges={['bottom']}>
      <Text style={styles.title}>Enter the code</Text>
      <Text style={styles.subtitle}>We sent a {OTP_LENGTH}-digit code by SMS to {maskedMobile}.</Text>

      <View style={styles.sms}>
        <Text style={styles.smsText}>Demo SMS: your Campusly code is {demoCode}</Text>
        <AppButton title="Fill" size="sm" icon="clipboard-outline" onPress={onFillCode} />
      </View>

      <AppTextInput
        label="Code"
        keyboardType="number-pad"
        maxLength={OTP_LENGTH}
        placeholder="123456"
        value={code}
        onChangeText={onChangeCode}
        onSubmitEditing={onSubmit}
        error={error}
        autoFocus
      />

      <View style={styles.actions}>
        <AppButton title="Verify and sign in" onPress={onSubmit} loading={isLoading} />
        <AppButton title="Change number" variant="secondary" onPress={onChangeNumber} />
      </View>
    </ScreenContainer>
  );
};

export default OtpScreen;
