import { StyleSheet } from 'react-native';

import { Color, FontSize, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Color.white,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  label: {
    flex: 1,
    fontSize: FontSize.md,
    color: Color.textPrimary,
  },
  detail: {
    fontSize: FontSize.sm,
    color: Color.textMuted,
  },
});
