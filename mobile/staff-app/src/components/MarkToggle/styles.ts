import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    gap: Spacing.xs - 2,
  },
  option: {
    width: Size.iconBox - 4,
    height: Size.iconBox - 8,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  selectedLabel: {
    color: Color.white,
  },
});
