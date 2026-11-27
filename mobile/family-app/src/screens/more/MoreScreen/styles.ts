import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Color.white,
    borderWidth: 1,
    borderColor: Color.border,
  },
  profileText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  name: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  list: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Color.border,
    overflow: 'hidden',
  },
});
