import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  text: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  label: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  detail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  note: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
  },
});
