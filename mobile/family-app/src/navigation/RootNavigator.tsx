import React from 'react';
import { DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAppSelector } from '@/redux/hooks';
import LoginScreen from '@/screens/auth/LoginScreen';
import OtpScreen from '@/screens/auth/OtpScreen';
import { linking } from '@/navigation/linking';
import MainTabs from '@/navigation/MainTabs';
import type { RootStackParamList } from '@/navigation/types';
import { Color } from '@/utils/Theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Color.primary,
    background: Color.canvas,
    card: Color.white,
    text: Color.textPrimary,
    border: Color.border,
  },
};

const RootNavigator = () => {
  const signedIn = useAppSelector((state) => state.session.user !== null);

  return (
    <NavigationContainer theme={navigationTheme} linking={linking}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {signedIn ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Otp" component={OtpScreen} options={{ headerShown: true, title: 'Verify', headerShadowVisible: false, headerStyle: { backgroundColor: Color.canvas } }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default RootNavigator;
