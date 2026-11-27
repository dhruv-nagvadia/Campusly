import { StyleSheet } from 'react-native';

import { Color, Spacing } from '@/utils/Theme';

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
});
