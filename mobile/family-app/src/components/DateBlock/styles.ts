import { StyleSheet } from 'react-native';

import { FontSize, FontWeight, Radius, Size } from '@/utils/Theme';

export const styles = StyleSheet.create({
  block: {
    width: Size.dateBlock,
    height: Size.dateBlock,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  month: {
    fontSize: FontSize.xxs,
    fontWeight: FontWeight.bold,
  },
  day: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
});
