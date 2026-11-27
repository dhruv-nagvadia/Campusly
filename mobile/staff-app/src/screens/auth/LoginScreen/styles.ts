import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  brand: {
    marginTop: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  logo: {
    width: Size.logo,
    height: Size.logo,
    borderRadius: Radius.xl,
    backgroundColor: Color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  logoText: {
    fontSize: FontSize.xxl + Spacing.xs,
    fontWeight: FontWeight.bold,
    color: Color.textOnPrimary,
  },
  logoBadge: {
    position: 'absolute',
    bottom: -Spacing.xs - Spacing.xxs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xxxs,
    borderRadius: Radius.md,
    backgroundColor: Color.white,
    borderWidth: Size.border,
    borderColor: Color.primaryBorder,
  },
  logoBadgeText: {
    fontSize: FontSize.xxs,
    fontWeight: FontWeight.bold,
    color: Color.primary,
    letterSpacing: 1,
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md + Spacing.xs,
    color: Color.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  form: {
    marginTop: Spacing.xl,
    gap: Spacing.lg,
  },
  spacer: {
    flex: 1,
    minHeight: Spacing.md,
  },
  footer: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm + Spacing.xs,
    color: Color.textSecondary,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  link: {
    color: Color.primary,
    textDecorationLine: 'underline',
  },
});
