import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  title: {
    fontSize: FontSize.section,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  action: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
  },
});
