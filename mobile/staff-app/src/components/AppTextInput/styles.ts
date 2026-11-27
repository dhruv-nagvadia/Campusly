import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xxs,
  },
  label: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  field: {
    height: Size.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Color.borderStrong,
    borderRadius: Radius.md,
    backgroundColor: Color.white,
    overflow: 'hidden',
  },
  fieldError: {
    borderColor: Color.danger,
  },
  prefixBox: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    backgroundColor: Color.sunken,
    borderRightWidth: Size.border,
    borderRightColor: Color.borderStrong,
  },
  prefix: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.sm,
    fontSize: FontSize.md,
    color: Color.textPrimary,
  },
  hint: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  error: {
    fontSize: FontSize.xs,
    color: Color.dangerText,
  },
});
