import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  yearCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  yearText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  yearPercent: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Color.successText,
  },
  yearLabel: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthLabel: {
    fontSize: FontSize.md + 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  arrow: {
    width: Size.iconBox,
    height: Size.iconBox,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.sunken,
  },
  arrowDisabled: {
    opacity: 0.35,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Color.textMuted,
    paddingBottom: Spacing.xs,
  },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    padding: Spacing.xxs - 1,
  },
  cellInner: {
    flex: 1,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: {
    borderWidth: 2,
    borderColor: Color.primary,
  },
  dayText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  summary: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    gap: Spacing.xxxs,
  },
  summaryValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  summaryLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  legendDot: {
    width: Size.dot + 2,
    height: Size.dot + 2,
    borderRadius: Radius.sm - 3,
  },
  legendText: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  markRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  markText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  markDate: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  markNote: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
