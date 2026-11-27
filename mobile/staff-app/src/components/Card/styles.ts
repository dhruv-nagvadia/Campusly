import { StyleSheet } from 'react-native';

import { Color, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  card: {
    backgroundColor: Color.white,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
    overflow: 'hidden',
  },
  padded: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  accent: {
    borderLeftWidth: Size.accentBar,
  },
  pressed: {
    opacity: 0.85,
  },
});
