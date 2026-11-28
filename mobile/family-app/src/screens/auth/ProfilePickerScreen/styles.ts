import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  title: {
    marginTop: Spacing.md,
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.base,
    lineHeight: FontSize.base + Spacing.xs,
    color: Color.textSecondary,
  },
  list: {
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.xl,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
    ...Shadow.card,
  },
  pressed: {
    borderColor: Color.primary,
    backgroundColor: Color.primaryFaint,
  },
  avatar: {
    width: Size.iconBoxLg + Spacing.xs,
    height: Size.iconBoxLg + Spacing.xs,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  text: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  name: {
    fontSize: FontSize.md + 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  note: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    color: Color.textMuted,
    textAlign: 'center',
  },
});
