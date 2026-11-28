import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summary: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  markAll: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
  },
  group: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  unreadRow: {
    backgroundColor: Color.primaryFaint,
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
    gap: Spacing.xxxs,
  },
  titleRow: {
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
  time: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
  },
  body: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm + Spacing.xxs + 2,
    color: Color.textSecondary,
  },
  dot: {
    width: Size.dot,
    height: Size.dot,
    borderRadius: Radius.pill,
    backgroundColor: Color.primary,
  },
});
