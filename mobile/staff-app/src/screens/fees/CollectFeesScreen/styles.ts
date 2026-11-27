import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  rowDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  rowText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  name: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  change: {
    alignSelf: 'flex-start',
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
    textDecorationLine: 'underline',
  },
  hint: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    textAlign: 'center',
    padding: Spacing.md,
  },
  dueTitle: {
    fontSize: FontSize.base + 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  rowEnd: {
    alignItems: 'flex-end',
    gap: Spacing.xxs,
  },
  amount: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  modes: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  cashLine: {
    marginTop: -Spacing.xs,
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Color.textSecondary,
  },
  totalValue: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  receiptNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  receiptText: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
