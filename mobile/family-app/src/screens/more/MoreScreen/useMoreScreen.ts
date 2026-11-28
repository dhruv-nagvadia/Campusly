import { useState } from 'react';
import { Linking } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useLogoutMutation } from '@/redux/api/auth/authApi';
import { baseApi } from '@/redux/api/baseApi';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { signedOut } from '@/redux/slices/session/sessionSlice';
import { APP_VERSION, SCHOOL_EMAIL, SCHOOL_PHONE } from '@/utils/Constants';

import type { MoreSection } from './types';

export const useMoreScreen = () => {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const { navigation, openTab } = useAppNavigation();
  const user = useAppSelector((state) => state.session.user);
  const language = useAppSelector((state) => state.ui.language);
  const [logout, { isLoading }] = useLogoutMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isParent = user?.role === 'parent';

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

  const sections: MoreSection[] = [
    {
      title: isParent ? 'My child' : 'My school',
      items: [
        ...(isParent ? [{ key: 'child', label: 'Aarav’s profile', icon: 'person-circle-outline' as const, onPress: () => navigation.navigate('ChildProfile') }] : []),
        { key: 'attendance', label: 'Attendance', icon: 'calendar-outline', onPress: () => navigation.navigate('Attendance') },
        { key: 'results', label: 'Results', icon: 'ribbon-outline', onPress: () => navigation.navigate('Results') },
        { key: 'calendar', label: 'School calendar', icon: 'today-outline', onPress: () => navigation.navigate('Calendar') },
        { key: 'bus', label: 'School bus', icon: 'bus-outline', onPress: () => navigation.navigate('BusTracking') },
        ...(isParent ? [{ key: 'receipts', label: 'Payments and receipts', icon: 'receipt-outline' as const, onPress: () => openTab('Fees') }] : []),
      ],
    },
    {
      title: 'App',
      items: [
        { key: 'notifications', label: 'Notifications', icon: 'notifications-outline', onPress: () => navigation.navigate('Notifications') },
        { key: 'settings', label: 'Language and alerts', icon: 'settings-outline', detail: language === 'gu' ? 'ગુજરાતી' : 'English', onPress: () => navigation.navigate('Settings') },
      ],
    },
    {
      title: 'Help',
      items: [
        { key: 'call', label: 'Call the school office', icon: 'call-outline', detail: SCHOOL_PHONE, onPress: () => open(`tel:${SCHOOL_PHONE.replace(/\s/g, '')}`, `Call ${SCHOOL_PHONE}`) },
        { key: 'email', label: 'Email the school', icon: 'mail-outline', onPress: () => open(`mailto:${SCHOOL_EMAIL}`, `Write to ${SCHOOL_EMAIL}`) },
        { key: 'about', label: 'About Campusly', icon: 'information-circle-outline', detail: `v${APP_VERSION}`, onPress: () => toast(`Campusly Family ${APP_VERSION} · Demo build`, 'info') },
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
