import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  note: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  detail: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm + Spacing.xs - 2,
    color: Color.textSecondary,
  },
  requester: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  requesterText: {
    flex: 1,
  },
  requesterLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  requesterName: {
    fontSize: FontSize.base,
    color: Color.textPrimary,
  },
  requesterStrong: {
    fontWeight: FontWeight.semibold,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
  },
  remark: {
    fontSize: FontSize.sm,
    fontStyle: 'italic',
    color: Color.textSecondary,
  },
});
