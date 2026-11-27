import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    padding: Spacing.md,
    gap: Spacing.xxxs,
  },
  pressed: {
    opacity: 0.85,
  },
  icon: {
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  value: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
  },
  detail: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
});
