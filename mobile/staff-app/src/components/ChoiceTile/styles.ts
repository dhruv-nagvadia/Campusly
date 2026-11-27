import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  tile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xxs,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  selected: {
    borderWidth: Size.border + 1,
    borderColor: Color.primary,
    backgroundColor: Color.primarySoft,
  },
  label: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  selectedLabel: {
    color: Color.primary,
  },
});
