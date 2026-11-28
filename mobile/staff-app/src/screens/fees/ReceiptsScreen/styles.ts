import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  total: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  text: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  who: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  small: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  amount: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
});
