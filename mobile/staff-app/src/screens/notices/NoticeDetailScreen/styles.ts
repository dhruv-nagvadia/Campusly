import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  pills: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  title: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  body: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md + Spacing.sm - 2,
    color: Color.textPrimary,
  },
  attachment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  attachmentName: {
    flex: 1,
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  spacer: {
    flex: 1,
  },
});
