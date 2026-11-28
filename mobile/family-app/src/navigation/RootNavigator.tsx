import React from 'react';
import { DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAppSelector } from '@/redux/hooks';
import AttendanceScreen from '@/screens/attendance/AttendanceScreen';
import LoginScreen from '@/screens/auth/LoginScreen';
import OtpScreen from '@/screens/auth/OtpScreen';
import ProfilePickerScreen from '@/screens/auth/ProfilePickerScreen';
import BusTrackingScreen from '@/screens/bus/BusTrackingScreen';
import CalendarScreen from '@/screens/calendar/CalendarScreen';
import ChildProfileScreen from '@/screens/child/ChildProfileScreen';
import HomeworkDetailScreen from '@/screens/diary/HomeworkDetailScreen';
import PaymentSuccessScreen from '@/screens/fees/PaymentSuccessScreen';
import ReceiptScreen from '@/screens/fees/ReceiptScreen';
import ChatThreadScreen from '@/screens/messages/ChatThreadScreen';
import CircularDetailScreen from '@/screens/messages/CircularDetailScreen';
import SettingsScreen from '@/screens/more/SettingsScreen';
import NotificationsScreen from '@/screens/notifications/NotificationsScreen';
import PickupScreen from '@/screens/pickup/PickupScreen';
import ResultDetailScreen from '@/screens/results/ResultDetailScreen';
import ResultsScreen from '@/screens/results/ResultsScreen';
import { linking } from '@/navigation/linking';
import MainTabs from '@/navigation/MainTabs';
import { detailScreenOptions } from '@/navigation/stackOptions';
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
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Group screenOptions={detailScreenOptions}>
              <Stack.Screen name="BusTracking" component={BusTrackingScreen} options={{ title: 'School bus' }} />
              <Stack.Screen name="Results" component={ResultsScreen} options={{ title: 'Results' }} />
              <Stack.Screen name="ResultDetail" component={ResultDetailScreen} options={{ title: 'Result' }} />
              <Stack.Screen name="Attendance" component={AttendanceScreen} options={{ title: 'Attendance' }} />
              <Stack.Screen name="Calendar" component={CalendarScreen} options={{ title: 'School calendar' }} />
              <Stack.Screen name="Pickup" component={PickupScreen} options={{ title: 'Early pickup' }} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
              <Stack.Screen name="ChildProfile" component={ChildProfileScreen} options={{ title: 'Child profile' }} />
              <Stack.Screen name="Receipt" component={ReceiptScreen} options={{ title: 'Fee receipt' }} />
              <Stack.Screen name="PaymentSuccess" component={PaymentSuccessScreen} options={{ headerShown: false, gestureEnabled: false }} />
              <Stack.Screen name="HomeworkDetail" component={HomeworkDetailScreen} options={{ title: 'Homework' }} />
              <Stack.Screen name="CircularDetail" component={CircularDetailScreen} options={{ title: 'Circular' }} />
              <Stack.Screen name="ChatThread" component={ChatThreadScreen} options={{ title: 'Chat' }} />
              <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Language and alerts' }} />
            </Stack.Group>
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Group screenOptions={detailScreenOptions}>
              <Stack.Screen name="Otp" component={OtpScreen} options={{ title: 'Verify' }} />
              <Stack.Screen name="ProfilePicker" component={ProfilePickerScreen} options={{ title: 'Choose profile' }} />
            </Stack.Group>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default RootNavigator;
