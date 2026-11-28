import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  title: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  details: {
    fontSize: FontSize.base,
    color: Color.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  roll: {
    width: Size.iconBox - 4,
    height: Size.iconBox - 8,
    borderRadius: Radius.md,
    backgroundColor: Color.sunken,
    textAlign: 'center',
    lineHeight: Size.iconBox - 8,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
    overflow: 'hidden',
  },
  name: {
    flex: 1,
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    flex: 1,
  },
  action: {
    flex: 1,
  },
});
