import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  header: {
    padding: Spacing.lg,
    gap: Spacing.xs,
    borderRadius: Radius.xl,
    backgroundColor: Color.textPrimary,
    ...Shadow.floating,
  },
  route: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  headerMeta: {
    fontSize: FontSize.sm,
    color: Color.white,
    opacity: 0.8,
  },
  track: {
    height: Spacing.xs,
    borderRadius: Radius.pill,
    backgroundColor: Color.white,
    opacity: 0.25,
  },
  trackFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: Radius.pill,
    backgroundColor: Color.white,
  },
  trackWrap: {
    marginTop: Spacing.xs,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.lg,
    marginTop: Spacing.xs,
  },
  stat: {
    gap: Spacing.xxxs,
  },
  statValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Color.white,
    opacity: 0.75,
  },
  nowLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
    letterSpacing: 0.5,
  },
  nowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  nowText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  stopName: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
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
  name: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  toggles: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  toggle: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs - 2,
    borderRadius: Radius.pill,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
  },
  toggleOn: {
    borderColor: Color.success,
    backgroundColor: Color.success,
  },
  toggleAbsent: {
    borderColor: Color.danger,
    backgroundColor: Color.danger,
  },
  toggleText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  toggleTextOn: {
    color: Color.white,
  },
  sos: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    height: Size.buttonHeight,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.dangerBorder,
    backgroundColor: Color.dangerFaint,
  },
  sosText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.dangerText,
  },
  papers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Color.successFaint,
  },
  papersText: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Color.successText,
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
