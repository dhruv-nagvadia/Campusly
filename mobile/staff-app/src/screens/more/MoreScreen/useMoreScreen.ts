import { useState } from 'react';
import { Linking } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useLogoutMutation } from '@/redux/api/auth/authApi';
import { baseApi } from '@/redux/api/baseApi';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { signedOut } from '@/redux/slices/session/sessionSlice';
import { APP_VERSION, SCHOOL_EMAIL, SCHOOL_PHONE } from '@/utils/Constants';

import type { MoreItem, MoreSection } from './types';

export const useMoreScreen = () => {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const { navigation, openTab } = useAppNavigation();
  const user = useAppSelector((state) => state.session.user);
  const language = useAppSelector((state) => state.ui.language);
  const [logout, { isLoading }] = useLogoutMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const role = user?.role;

  const open = async (url: string, fallback: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      toast(fallback, 'info');
    }
  };

  const onSignOut = async () => {
    try {
      await logout().unwrap();
    } finally {
      // Sign out locally even if the server call fails.
      setConfirmOpen(false);
      dispatch(baseApi.util.resetApiState());
      dispatch(signedOut());
    }
  };

  const work: MoreItem[] = [
    ...(role === 'teacher'
      ? [
          { key: 'timetable', label: 'My timetable', icon: 'time-outline' as const, onPress: () => navigation.navigate('Timetable') },
          { key: 'homework', label: 'Homework', icon: 'create-outline' as const, onPress: () => openTab('Homework') },
        ]
      : []),
    ...(role === 'principal'
      ? [
          { key: 'approvals', label: 'Approvals', icon: 'checkmark-done-circle-outline' as const, onPress: () => openTab('Approvals') },
          { key: 'receipts', label: 'All receipts', icon: 'receipt-outline' as const, onPress: () => navigation.navigate('AllReceipts') },
        ]
      : []),
    ...(role === 'cashier' ? [{ key: 'collection', label: 'Today’s collection', icon: 'cash-outline' as const, onPress: () => openTab('Collection') }] : []),
    { key: 'notices', label: 'Staff notices', icon: 'megaphone-outline', onPress: () => navigation.navigate('AllNotices') },
  ];

  const sections: MoreSection[] = [
    { title: 'My work', items: work },
    {
      title: 'Me',
      items: [
        { key: 'punch', label: 'My attendance', icon: 'finger-print-outline', onPress: () => (role === 'driver' ? openTab('MyAttendance') : navigation.navigate('Punch')) },
        { key: 'leave', label: 'Leave', icon: 'calendar-outline', onPress: () => (role === 'driver' ? openTab('Leave') : navigation.navigate('Leaves')) },
        { key: 'notifications', label: 'Notifications', icon: 'notifications-outline', onPress: () => navigation.navigate('Notifications') },
        { key: 'settings', label: 'Language and alerts', icon: 'settings-outline', detail: language === 'gu' ? 'ગુજરાતી' : 'English', onPress: () => navigation.navigate('Settings') },
      ],
    },
    {
      title: 'Help',
      items: [
        { key: 'call', label: 'Call the school office', icon: 'call-outline', detail: SCHOOL_PHONE, onPress: () => open(`tel:${SCHOOL_PHONE.replace(/\s/g, '')}`, `Call ${SCHOOL_PHONE}`) },
        { key: 'email', label: 'Email the office', icon: 'mail-outline', onPress: () => open(`mailto:${SCHOOL_EMAIL}`, `Write to ${SCHOOL_EMAIL}`) },
        { key: 'about', label: 'About Campusly', icon: 'information-circle-outline', detail: `v${APP_VERSION}`, onPress: () => toast(`Campusly Staff ${APP_VERSION} · Demo build`, 'info') },
      ],
    },
  ];

  return {
    user,
    sections,
    confirmOpen,
    isSigningOut: isLoading,
    onAskSignOut: () => setConfirmOpen(true),
    onCancelSignOut: () => setConfirmOpen(false),
    onSignOut,
  };
};
