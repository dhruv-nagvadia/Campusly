import { StyleSheet } from 'react-native';

import { Color, FontSize, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  input: {
    minHeight: Size.inputHeight * 2.2,
    maxHeight: Size.inputHeight * 4,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    fontSize: FontSize.md,
    color: Color.textPrimary,
    textAlignVertical: 'top',
  },
  counter: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.xs,
    fontSize: FontSize.xs,
    color: Color.textMuted,
  },
});
