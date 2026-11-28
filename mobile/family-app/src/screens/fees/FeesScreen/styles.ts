import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  childPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    height: Size.searchHeight,
    borderRadius: Radius.md,
    backgroundColor: Color.primarySoft,
  },
  childLabel: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.primaryDark,
  },
  summaryTop: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  summaryText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  totalLabel: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  totalValue: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  divider: {
    height: Size.border,
    backgroundColor: Color.border,
  },
  paidRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  paidLabel: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  paidValue: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  secure: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xxs,
  },
  secureText: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  rowDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  rowText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  rowTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  rowMeta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  rowEnd: {
    alignItems: 'flex-end',
    gap: Spacing.xxs,
  },
  amount: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  pillEnd: {
    alignSelf: 'flex-end',
  },
  empty: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    padding: Spacing.md,
  },
});
