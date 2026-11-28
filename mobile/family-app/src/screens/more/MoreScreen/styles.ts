import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Color.primary,
    ...Shadow.floating,
  },
  avatar: {
    width: Size.iconBoxLg + Spacing.xs,
    height: Size.iconBoxLg + Spacing.xs,
    borderRadius: Radius.pill,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  profileText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  name: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.white,
    opacity: 0.85,
  },
  list: {
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
    overflow: 'hidden',
  },
  divider: {
    height: Size.border,
    backgroundColor: Color.border,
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
  footer: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
    textAlign: 'center',
  },
});
