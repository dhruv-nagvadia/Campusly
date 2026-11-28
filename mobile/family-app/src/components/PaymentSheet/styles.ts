import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Color.primaryFaint,
  },
  summaryLabel: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  summaryFor: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  amount: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.primaryDark,
  },
  options: {
    gap: Spacing.xs,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
  },
  optionSelected: {
    borderWidth: Size.border + 1,
    borderColor: Color.primary,
    backgroundColor: Color.primaryFaint,
  },
  optionText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  optionLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  optionDetail: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  processing: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xl,
  },
  processingTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  processingText: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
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
});
