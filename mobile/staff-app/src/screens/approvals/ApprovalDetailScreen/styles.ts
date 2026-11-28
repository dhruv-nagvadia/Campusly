import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  title: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  detail: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md + Spacing.sm - 2,
    color: Color.textPrimary,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  personText: {
    flex: 1,
    gap: Spacing.xxxs,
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
  step: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'flex-start',
  },
  stepDot: {
    width: Size.dot + 4,
    height: Size.dot + 4,
    marginTop: Spacing.xxs,
    borderRadius: Radius.pill,
    backgroundColor: Color.borderStrong,
  },
  stepDone: {
    backgroundColor: Color.success,
  },
  stepText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  remark: {
    fontSize: FontSize.base,
    fontStyle: 'italic',
    color: Color.textPrimary,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    flex: 1,
  },
  action: {
    flex: 1,
  },
});
