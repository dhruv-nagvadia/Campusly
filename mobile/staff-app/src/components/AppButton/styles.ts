import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  base: {
    height: Size.buttonHeight,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  compact: {
    height: Size.buttonHeightMd,
  },
  sm: {
    height: Size.buttonHeightSm,
    paddingHorizontal: Spacing.sm,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  primary: {
    backgroundColor: Color.primary,
    borderColor: Color.primary,
  },
  secondary: {
    backgroundColor: Color.white,
    borderColor: Color.borderStrong,
  },
  danger: {
    backgroundColor: Color.white,
    borderColor: Color.danger,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  smLabel: {
    fontSize: FontSize.sm,
  },
  primaryLabel: {
    color: Color.textOnPrimary,
  },
  secondaryLabel: {
    color: Color.textPrimary,
  },
  dangerLabel: {
    color: Color.dangerText,
  },
});
