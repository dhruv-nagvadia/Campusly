import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: FontSize.md + 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  percent: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  overall: {
    flex: 1,
    paddingBottom: Spacing.xxs,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
