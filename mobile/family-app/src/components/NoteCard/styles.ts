import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginHorizontal: -Spacing.md,
    marginTop: -Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Color.primaryFaint,
  },
  title: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.primaryDark,
  },
  text: {
    fontSize: FontSize.md - 1,
    lineHeight: FontSize.md + Spacing.xs - 2,
    color: Color.textPrimary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footer: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  reply: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  replyText: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
  },
});
