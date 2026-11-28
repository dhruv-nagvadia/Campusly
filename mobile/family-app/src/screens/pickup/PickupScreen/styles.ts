import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  personText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  name: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  verify: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  verifyText: {
    fontSize: FontSize.sm,
    color: Color.successText,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
  },
  codeCard: {
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Color.primaryFaint,
    borderWidth: Size.border,
    borderColor: Color.primaryBorder,
  },
  codeLabel: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.primaryDark,
  },
  digits: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  digit: {
    width: Size.iconBoxLg + Spacing.xxs,
    height: Size.iconBoxLg + Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  digitText: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  codeNote: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
    textAlign: 'center',
  },
  log: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  logText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  declined: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  declinedText: {
    flex: 1,
    fontSize: FontSize.base,
    color: Color.textPrimary,
  },
});
