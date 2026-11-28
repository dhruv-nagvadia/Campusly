import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Color.primaryFaint,
  },
  noteText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Color.primaryDark,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  text: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  name: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  when: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  student: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  message: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  unread: {
    color: Color.textPrimary,
    fontWeight: FontWeight.semibold,
  },
});
