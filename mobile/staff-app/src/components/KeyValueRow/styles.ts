import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  label: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  value: {
    flex: 1,
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
    textAlign: 'right',
  },
  strong: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
});
