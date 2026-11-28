import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Color.primary,
    ...Shadow.floating,
  },
  avatar: {
    width: Size.iconBoxLg * 1.6,
    height: Size.iconBoxLg * 1.6,
    borderRadius: Radius.pill,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  name: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  classLine: {
    fontSize: FontSize.base,
    color: Color.white,
    opacity: 0.9,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    borderRadius: Radius.xl,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  guardian: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  guardianText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  guardianName: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  call: {
    width: Size.iconBox,
    height: Size.iconBox,
    borderRadius: Radius.pill,
    backgroundColor: Color.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medical: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  medicalText: {
    flex: 1,
    fontSize: FontSize.base,
    color: Color.textPrimary,
  },
  change: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
    textAlign: 'center',
  },
});
