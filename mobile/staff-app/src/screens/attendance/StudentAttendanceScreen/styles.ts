import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const CHART_HEIGHT = 80;

export const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  heroText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  big: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  percent: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.successText,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    height: CHART_HEIGHT + Spacing.lg,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  bar: {
    width: '60%',
    borderTopLeftRadius: Radius.sm,
    borderTopRightRadius: Radius.sm,
    backgroundColor: Color.primary,
  },
  barToday: {
    backgroundColor: Color.success,
  },
  barLabel: {
    fontSize: FontSize.xxs,
    color: Color.textSecondary,
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderLeftWidth: Size.accentBar,
    borderColor: Color.dangerBorder,
    borderLeftColor: Color.danger,
    backgroundColor: Color.dangerFaint,
  },
  alertText: {
    flex: 1,
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  row: {
    gap: Spacing.xs,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  classLabel: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
});
