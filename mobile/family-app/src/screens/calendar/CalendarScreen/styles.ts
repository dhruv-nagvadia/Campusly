import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  month: {
    marginTop: Spacing.xs,
    fontSize: FontSize.section,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  event: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  text: {
    flex: 1,
    gap: Spacing.xxs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  metaText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  note: {
    fontSize: FontSize.sm,
    color: Color.textPrimary,
  },
  add: {
    marginTop: Spacing.xxs,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
  },
});
