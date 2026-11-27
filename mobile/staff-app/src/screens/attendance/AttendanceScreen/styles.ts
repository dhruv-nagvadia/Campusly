import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  classBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    height: Size.searchHeight,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Color.primarySoft,
  },
  classLabel: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs - 2,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  dateText: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  status: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  statusDone: {
    color: Color.successText,
    fontWeight: FontWeight.semibold,
  },
  counts: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  count: {
    flex: 1,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    gap: Spacing.xxxs,
  },
  countLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  countValue: {
    fontSize: FontSize.xl - 4,
    fontWeight: FontWeight.bold,
  },
  tools: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  toolMain: {
    flex: 1,
  },
  searchButton: {
    width: Size.buttonHeight,
    height: Size.buttonHeight,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonActive: {
    borderColor: Color.primary,
    backgroundColor: Color.primarySoft,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm,
  },
  rowDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  roll: {
    width: Size.iconBox - 4,
    height: Size.iconBox - 8,
    borderRadius: Radius.md,
    backgroundColor: Color.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rollText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  name: {
    flex: 1,
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  empty: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    padding: Spacing.md,
    textAlign: 'center',
  },
  summary: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  submit: {
    flex: 1.4,
  },
});
