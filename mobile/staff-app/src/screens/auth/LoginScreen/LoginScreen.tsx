import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import AppTextInput from '@/components/AppTextInput';
import DemoAccountList from '@/components/DemoAccountList';
import ScreenContainer from '@/components/ScreenContainer';
import { APP_NAME, MOBILE_LENGTH } from '@/utils/Constants';

import { styles } from './styles';
import type { LoginScreenProps } from './types';
import { useLoginScreen } from './useLoginScreen';

const LoginScreen = (props: LoginScreenProps) => {
  const { mobile, error, isLoading, demoAccounts, demoMobile, onChangeMobile, onSubmit, onUseDemo, onOpenTerms, onOpenPrivacy } =
    useLoginScreen(props);

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>C</Text>
          <View style={styles.logoBadge}>
            <Text style={styles.logoBadgeText}>STAFF</Text>
          </View>
        </View>
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>Sign in with your registered mobile number.</Text>
      </View>

      <View style={styles.form}>
        <AppTextInput
          label="Mobile number"
          prefix="+91"
          keyboardType="number-pad"
          maxLength={MOBILE_LENGTH}
          placeholder="98250 50001"
          value={mobile}
          onChangeText={onChangeMobile}
          onSubmitEditing={onSubmit}
          error={error}
        />
        <AppButton title="Get OTP" onPress={onSubmit} loading={isLoading} />
      </View>

      {demoAccounts.length > 0 ? (
        <DemoAccountList accounts={demoAccounts} pendingMobile={demoMobile} onSelect={onUseDemo} />
      ) : null}

      <View style={styles.spacer} />

      <Text style={styles.footer}>
        By continuing you agree to the{'\n'}
        <Text style={styles.link} onPress={onOpenTerms}>
          Terms
        </Text>
        {' and '}
        <Text style={styles.link} onPress={onOpenPrivacy}>
          Privacy Policy
        </Text>
      </Text>
    </ScreenContainer>
  );
};

export default LoginScreen;
