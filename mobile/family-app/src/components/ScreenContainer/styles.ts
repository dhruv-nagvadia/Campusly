import { StyleSheet } from 'react-native';

import { Color, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Color.canvas,
  },
  content: {
    flexGrow: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Color.white,
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
});
