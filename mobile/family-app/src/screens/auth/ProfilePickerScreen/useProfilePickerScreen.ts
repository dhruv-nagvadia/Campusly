import { useState } from 'react';

import { useSelectProfileMutation } from '@/redux/api/auth/authApi';
import { useAppDispatch } from '@/redux/hooks';
import { signedIn } from '@/redux/slices/session/sessionSlice';
import { useToast } from '@/hooks/useToast';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ProfilePickerScreenProps } from './types';

export const useProfilePickerScreen = ({ route }: ProfilePickerScreenProps) => {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [selectProfile] = useSelectProfileMutation();

  const onSelect = async (profileId: string) => {
    setPendingId(profileId);
    try {
      const session = await selectProfile({ profileId }).unwrap();
      dispatch(signedIn(session));
    } catch (error) {
      toast(getErrorMessage(error), 'danger');
      setPendingId(null);
    }
  };

  return { profiles: route.params.profiles, pendingId, onSelect };
};
