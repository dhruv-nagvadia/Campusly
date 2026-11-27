import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  rowDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  lead: {
    width: Size.icon,
    alignItems: 'center',
    paddingTop: Spacing.xxxs,
  },
  dot: {
    width: Size.dot + 2,
    height: Size.dot + 2,
    marginTop: Spacing.xxs,
    borderRadius: Radius.pill,
    backgroundColor: Color.primary,
  },
  body: {
    flex: 1,
    gap: Spacing.xxs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  date: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  preview: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm + Spacing.xxs + 2,
    color: Color.textSecondary,
  },
  empty: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    padding: Spacing.md,
    textAlign: 'center',
  },
});
