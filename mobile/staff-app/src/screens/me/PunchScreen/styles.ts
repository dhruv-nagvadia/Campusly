import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

const BUTTON = Size.iconBoxLg * 2.4;

export const styles = StyleSheet.create({
  clockCard: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Color.white,
    borderWidth: Size.border,
    borderColor: Color.border,
    ...Shadow.card,
  },
  date: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  clock: {
    fontSize: FontSize.xxl + Spacing.md,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
    letterSpacing: 1,
  },
  ring: {
    width: BUTTON + Spacing.lg,
    height: BUTTON + Spacing.lg,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.primarySoft,
  },
  ringOut: {
    backgroundColor: Color.warningSoft,
  },
  ringDone: {
    backgroundColor: Color.successSoft,
  },
  button: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xxs,
    backgroundColor: Color.primary,
    ...Shadow.floating,
  },
  buttonOut: {
    backgroundColor: Color.warning,
  },
  buttonDone: {
    backgroundColor: Color.success,
  },
  buttonLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  today: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  shift: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  gps: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Color.successFaint,
    borderWidth: Size.border,
    borderColor: Color.successBorder,
  },
  gpsText: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Color.successText,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  stat: {
    flex: 1,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    gap: Spacing.xxxs,
  },
  statValue: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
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
  rowText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  rowTitle: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  rowMeta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
