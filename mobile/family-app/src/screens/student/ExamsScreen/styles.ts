import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  heading: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  entry: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  text: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  subject: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  syllabus: {
    fontSize: FontSize.sm,
    color: Color.textPrimary,
  },
});
