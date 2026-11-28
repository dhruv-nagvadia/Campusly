import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { toastHidden } from '@/redux/slices/ui/uiSlice';
import { Motion } from '@/utils/Theme';

export const useToastHost = () => {
  const dispatch = useAppDispatch();
  const toast = useAppSelector((state) => state.ui.toast);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return undefined;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: Motion.base, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(progress, { toValue: 0, duration: Motion.base, useNativeDriver: true }).start(() =>
        dispatch(toastHidden(toast.id)),
      );
    }, Motion.toast);
    return () => clearTimeout(timer);
  }, [toast, progress, dispatch]);

  return {
    toast,
    animatedStyle: {
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
    },
    onDismiss: () => toast && dispatch(toastHidden(toast.id)),
  };
};
