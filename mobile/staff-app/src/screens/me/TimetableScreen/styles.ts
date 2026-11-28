import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: {
    fontSize: FontSize.section,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  time: {
    width: Size.iconBox * 1.6,
  },
  start: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  end: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  text: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  subject: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  muted: {
    color: Color.textMuted,
    fontWeight: FontWeight.regular,
  },
  breakRow: {
    backgroundColor: Color.sunken,
  },
  dot: {
    width: Size.dot,
    height: Size.dot,
    borderRadius: Radius.pill,
    backgroundColor: Color.primary,
  },
});
