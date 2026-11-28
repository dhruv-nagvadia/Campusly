import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const CHART_HEIGHT = 90;

export const styles = StyleSheet.create({
  hero: {
    padding: Spacing.lg,
    gap: Spacing.xxs,
    borderRadius: Radius.xl,
    backgroundColor: Color.primary,
    ...Shadow.floating,
  },
  heroLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.white,
    opacity: 0.85,
  },
  heroAmount: {
    fontSize: FontSize.xxl + Spacing.xxs,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  heroMeta: {
    fontSize: FontSize.sm,
    color: Color.white,
    opacity: 0.85,
  },
  mode: {
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  modeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  modeText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  modeLabel: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  amount: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
    height: CHART_HEIGHT + Spacing.xl,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  bar: {
    width: '62%',
    borderTopLeftRadius: Radius.sm,
    borderTopRightRadius: Radius.sm,
    backgroundColor: Color.primarySoft,
  },
  barToday: {
    backgroundColor: Color.primary,
  },
  barLabel: {
    fontSize: FontSize.xxs,
    color: Color.textSecondary,
  },
  cash: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  cashText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  cashAmount: {
    fontSize: FontSize.lg,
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
  sheetText: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sheetAction: {
    flex: 1,
  },
});
