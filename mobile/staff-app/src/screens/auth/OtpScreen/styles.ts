import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  title: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  sms: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Color.successSoft,
  },
  smsText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.successText,
  },
  actions: {
    gap: Spacing.sm,
  },
});
