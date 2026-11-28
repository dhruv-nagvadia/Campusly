import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { Motion } from '@/utils/Theme';

/** A soft pulse shared by every skeleton block. */
export const useSkeleton = () => {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: Motion.pulse, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: Motion.pulse, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return pulse;
};
