import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
    gap: Spacing.sm,
    backgroundColor: Color.canvas,
  },
  inline: {
    flex: 0,
    paddingVertical: Spacing.xl,
    backgroundColor: 'transparent',
  },
  iconCircle: {
    width: Size.iconBoxLg + Spacing.md,
    height: Size.iconBoxLg + Spacing.md,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
    textAlign: 'center',
  },
  message: {
    fontSize: FontSize.base,
    lineHeight: FontSize.base + Spacing.xs - 2,
    color: Color.textSecondary,
    textAlign: 'center',
    maxWidth: 300,
  },
  action: {
    marginTop: Spacing.xs,
    minWidth: 160,
  },
});
