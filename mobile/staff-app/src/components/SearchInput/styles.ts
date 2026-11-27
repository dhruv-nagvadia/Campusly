import { StyleSheet } from 'react-native';

import { Color, FontSize, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  field: {
    height: Size.searchHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  input: {
    flex: 1,
    fontSize: FontSize.base,
    color: Color.textPrimary,
  },
});
