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
  topRow: {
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
  when: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  preview: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm + Spacing.xs - 2,
    color: Color.textSecondary,
  },
  dot: {
    width: Size.dot,
    height: Size.dot,
    borderRadius: Radius.pill,
    backgroundColor: Color.primary,
  },
});
