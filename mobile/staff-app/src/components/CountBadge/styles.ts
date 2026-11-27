import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  badge: {
    minWidth: Size.badge,
    height: Size.badge,
    paddingHorizontal: Spacing.xxs,
    borderRadius: Radius.pill,
    backgroundColor: Color.notification,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: FontSize.xxs,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
});
