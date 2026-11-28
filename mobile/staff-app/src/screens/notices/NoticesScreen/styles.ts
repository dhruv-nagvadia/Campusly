import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  text: {
    flex: 1,
    gap: Spacing.xxs,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  preview: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm + Spacing.xs - 2,
    color: Color.textSecondary,
  },
  meta: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
  },
  dot: {
    width: Size.dot,
    height: Size.dot,
    borderRadius: Radius.pill,
    backgroundColor: Color.primary,
  },
});
