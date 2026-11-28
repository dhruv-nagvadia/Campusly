import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  label: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  field: {
    gap: Spacing.xs,
  },
  details: {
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  switchText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  hint: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
