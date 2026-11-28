import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  top: {
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xxl,
  },
  check: {
    width: Size.iconBoxLg * 2,
    height: Size.iconBoxLg * 2,
    borderRadius: Radius.pill,
    backgroundColor: Color.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: Spacing.sm,
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  amount: {
    fontSize: FontSize.xxl + Spacing.xs,
    fontWeight: FontWeight.bold,
    color: Color.successText,
  },
  sub: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    textAlign: 'center',
  },
  details: {
    marginTop: Spacing.md,
  },
  spacer: {
    flex: 1,
  },
  actions: {
    gap: Spacing.sm,
  },
});
