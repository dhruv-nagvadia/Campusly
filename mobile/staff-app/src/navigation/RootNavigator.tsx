import React from 'react';
import { DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAppSelector } from '@/redux/hooks';
import ApprovalDetailScreen from '@/screens/approvals/ApprovalDetailScreen';
import ClassAbsenteesScreen from '@/screens/attendance/ClassAbsenteesScreen';
import LoginScreen from '@/screens/auth/LoginScreen';
import OtpScreen from '@/screens/auth/OtpScreen';
import ChatThreadScreen from '@/screens/chat/ChatThreadScreen';
import CollectSuccessScreen from '@/screens/fees/CollectSuccessScreen';
import ReceiptDetailScreen from '@/screens/fees/ReceiptDetailScreen';
import ReceiptsScreen from '@/screens/fees/ReceiptsScreen';
import GiveHomeworkScreen from '@/screens/homework/GiveHomeworkScreen';
import HomeworkDetailScreen from '@/screens/homework/HomeworkDetailScreen';
import ApplyLeaveScreen from '@/screens/me/ApplyLeaveScreen';
import LeaveScreen from '@/screens/me/LeaveScreen';
import PunchScreen from '@/screens/me/PunchScreen';
import TimetableScreen from '@/screens/me/TimetableScreen';
import SettingsScreen from '@/screens/more/SettingsScreen';
import NoticeDetailScreen from '@/screens/notices/NoticeDetailScreen';
import NoticesScreen from '@/screens/notices/NoticesScreen';
import NotificationsScreen from '@/screens/notifications/NotificationsScreen';
import TripRouteScreen from '@/screens/trip/TripRouteScreen';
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
              <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
              <Stack.Screen name="AllNotices" component={NoticesScreen} options={{ title: 'Staff notices' }} />
              <Stack.Screen name="NoticeDetail" component={NoticeDetailScreen} options={{ title: 'Notice' }} />
              <Stack.Screen name="ChatThread" component={ChatThreadScreen} options={{ title: 'Chat' }} />
              <Stack.Screen name="HomeworkDetail" component={HomeworkDetailScreen} options={{ title: 'Homework' }} />
              <Stack.Screen name="GiveHomework" component={GiveHomeworkScreen} options={{ title: 'Give homework', presentation: 'modal' }} />
              <Stack.Screen name="Timetable" component={TimetableScreen} options={{ title: 'My timetable' }} />
              <Stack.Screen name="Punch" component={PunchScreen} options={{ title: 'My attendance' }} />
              <Stack.Screen name="Leaves" component={LeaveScreen} options={{ title: 'Leave' }} />
              <Stack.Screen name="ApplyLeave" component={ApplyLeaveScreen} options={{ title: 'Apply for leave', presentation: 'modal' }} />
              <Stack.Screen name="ApprovalDetail" component={ApprovalDetailScreen} options={{ title: 'Request' }} />
              <Stack.Screen name="ClassAbsentees" component={ClassAbsenteesScreen} options={{ title: 'Class' }} />
              <Stack.Screen name="AllReceipts" component={ReceiptsScreen} options={{ title: 'Receipts' }} />
              <Stack.Screen name="ReceiptDetail" component={ReceiptDetailScreen} options={{ title: 'Fee receipt' }} />
              <Stack.Screen name="CollectSuccess" component={CollectSuccessScreen} options={{ headerShown: false, gestureEnabled: false }} />
              <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Language and alerts' }} />
              <Stack.Screen name="TripRoute" component={TripRouteScreen} options={{ title: 'Route map' }} />
            </Stack.Group>
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Otp" component={OtpScreen} options={{ ...detailScreenOptions, title: 'Verify' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default RootNavigator;
