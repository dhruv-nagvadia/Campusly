import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Color.canvas,
  },
  mapWrap: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
  },
  details: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  live: {
    position: 'absolute',
    top: Spacing.sm + Spacing.xs,
    left: Spacing.md + Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radius.pill,
    backgroundColor: Color.white,
    ...Shadow.card,
  },
  liveDot: {
    width: Size.dot,
    height: Size.dot,
    borderRadius: Radius.pill,
    backgroundColor: Color.success,
  },
  liveText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Color.successText,
  },
  panel: {
    borderRadius: Radius.xl,
    padding: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: Color.white,
    ...Shadow.floating,
  },
  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  etaText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  eta: {
    fontSize: FontSize.lg + 4,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  divider: {
    height: Size.border,
    backgroundColor: Color.border,
  },
  driver: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  driverText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  driverName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  call: {
    width: Size.iconBox + Spacing.xxs,
    height: Size.iconBox + Spacing.xxs,
    borderRadius: Radius.pill,
    backgroundColor: Color.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Color.warningFaint,
  },
  alertText: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Color.warningText,
  },
  stop: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  rail: {
    width: Size.iconSm + 2,
    alignItems: 'center',
  },
  railDot: {
    width: Size.mapDot,
    height: Size.mapDot,
    marginTop: Spacing.xxs,
    borderRadius: Radius.pill,
    borderWidth: 2,
    borderColor: Color.borderStrong,
    backgroundColor: Color.white,
  },
  railDotDone: {
    borderColor: Color.primary,
    backgroundColor: Color.primary,
  },
  railDotCurrent: {
    borderColor: Color.warning,
    backgroundColor: Color.warning,
  },
  railDotMine: {
    borderColor: Color.success,
    backgroundColor: Color.success,
  },
  railLine: {
    flex: 1,
    width: 2,
    marginVertical: Spacing.xxxs,
    backgroundColor: Color.border,
  },
  railLineDone: {
    backgroundColor: Color.primary,
  },
  stopText: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  stopName: {
    flex: 1,
    fontSize: FontSize.base,
    color: Color.textPrimary,
  },
  stopNameMine: {
    fontWeight: FontWeight.bold,
  },
  stopNameDone: {
    color: Color.textMuted,
  },
  stopTime: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  updated: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
    textAlign: 'center',
  },
});
