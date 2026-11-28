import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  headerText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  greeting: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  school: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  bell: {
    padding: Spacing.xxs,
  },
  bellBadge: {
    position: 'absolute',
    top: -Spacing.xxxs,
    right: -Spacing.xxs,
  },
  pickup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderLeftWidth: Size.accentBar,
    borderColor: Color.warningBorder,
    borderLeftColor: Color.warning,
    backgroundColor: Color.warningFaint,
  },
  pickupText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  pickupTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  pickupDetail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  child: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  childText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  childName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  childDetail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  hero: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.xxs,
    backgroundColor: Color.primary,
    overflow: 'hidden',
    ...Shadow.floating,
  },
  heroCircle: {
    position: 'absolute',
    right: -Spacing.xxl,
    top: -Spacing.xxl,
    width: Size.iconBoxLg * 3,
    height: Size.iconBoxLg * 3,
    borderRadius: Radius.pill,
    backgroundColor: Color.primaryDark,
    opacity: 0.6,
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
  heroLine: {
    fontSize: FontSize.sm,
    color: Color.white,
    opacity: 0.85,
  },
  heroButton: {
    marginTop: Spacing.sm,
    height: Size.buttonHeightMd + Spacing.xxs,
    borderRadius: Radius.md,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  paid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  paidText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.xl,
    backgroundColor: Color.white,
    borderWidth: Size.border,
    borderColor: Color.border,
  },
  bus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  busText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  busTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  busTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  busEta: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.successText,
  },
  busMeta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  eventDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  eventText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  eventTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  eventWhen: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
