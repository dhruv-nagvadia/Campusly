import { StyleSheet } from 'react-native';

import { Color, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  page: {
    flex: 1,
    padding: Spacing.md,
    gap: Spacing.md,
    backgroundColor: Color.canvas,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  half: {
    flex: 1,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  lines: {
    flex: 1,
    gap: Spacing.xs,
  },
});
