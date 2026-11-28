import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  balances: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  balance: {
    flex: 1,
    padding: Spacing.sm,
    gap: Spacing.xxs,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  balanceValue: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  balanceOf: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.regular,
    color: Color.textSecondary,
  },
  balanceLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  dates: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  reason: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  decided: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
  },
  cancel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.dangerText,
  },
});
