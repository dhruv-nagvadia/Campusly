import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  summaryText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  summaryTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  due: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  title: {
    fontSize: FontSize.md + 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
