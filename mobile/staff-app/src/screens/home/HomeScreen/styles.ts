import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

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
  subtitle: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  bell: {
    padding: Spacing.xxs,
  },
  bellDot: {
    position: 'absolute',
    top: Spacing.xxs,
    right: Spacing.xxs,
    width: Size.dot + 2,
    height: Size.dot + 2,
    borderRadius: Radius.pill,
    backgroundColor: Color.notification,
    borderWidth: 2,
    borderColor: Color.canvas,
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
    gap: Spacing.xxxs,
  },
  alertTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  alertDetail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.xl,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  goal: {
    gap: Spacing.xxs,
  },
  goalDivider: {
    paddingTop: Spacing.sm,
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  goalTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  goalValue: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  listTitle: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  trailing: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  punch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  badge: {
    width: Size.iconBox + 4,
    height: Size.iconBox + 4,
    borderRadius: Radius.md,
    backgroundColor: Color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  personText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  personName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  personDetail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  pills: {
    alignItems: 'flex-end',
    gap: Spacing.xxs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingRight: Spacing.sm,
    paddingLeft: Spacing.sm + Size.accentBar,
  },
  slotDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  slotNow: {
    borderLeftWidth: Size.accentBar,
    borderLeftColor: Color.primary,
    paddingLeft: Spacing.sm,
  },
  slotTime: {
    width: Size.iconBox + Spacing.xs,
  },
  slotStart: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  slotEnd: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  slotText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  slotSubject: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  slotDetail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
