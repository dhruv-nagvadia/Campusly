import { StyleSheet } from 'react-native';

import { Color, FontSize, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  message: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    textAlign: 'center',
  },
});
