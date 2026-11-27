import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  rowDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  body: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  name: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  time: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  role: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  message: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  replyWindow: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
    marginTop: Spacing.xxs,
  },
  empty: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    padding: Spacing.md,
    textAlign: 'center',
  },
});
