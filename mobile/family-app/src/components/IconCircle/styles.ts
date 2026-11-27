import { StyleSheet } from 'react-native';

import { Radius, Size } from '@/utils/Theme';

export const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  md: {
    width: Size.iconBox,
    height: Size.iconBox,
  },
  lg: {
    width: Size.iconBoxLg,
    height: Size.iconBoxLg,
  },
  circle: {
    borderRadius: Radius.pill,
  },
  square: {
    borderRadius: Radius.lg,
  },
});
