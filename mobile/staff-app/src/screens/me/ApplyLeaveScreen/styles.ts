import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  field: {
    gap: Spacing.xs,
  },
  label: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  error: {
    fontSize: FontSize.xs,
    color: Color.dangerText,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  grow: {
    flex: 1,
  },
  reason: {
    minHeight: Size.inputHeight * 2,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    fontSize: FontSize.md,
    color: Color.textPrimary,
    backgroundColor: Color.white,
    textAlignVertical: 'top',
  },
  reasonError: {
    borderColor: Color.danger,
  },
  note: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
