import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Spacing } from '@/utils/Theme';

const CHART_HEIGHT = 110;

export const styles = StyleSheet.create({
  chartTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.lg,
    height: CHART_HEIGHT + Spacing.xl,
    paddingTop: Spacing.sm,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  barValue: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  bar: {
    width: '70%',
    borderTopLeftRadius: Radius.md,
    borderTopRightRadius: Radius.md,
    backgroundColor: Color.primary,
  },
  barLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
    textAlign: 'center',
  },
});

export const CHART = { height: CHART_HEIGHT };
