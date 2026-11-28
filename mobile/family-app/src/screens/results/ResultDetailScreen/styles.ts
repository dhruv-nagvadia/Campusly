import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  hero: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.xxs,
    backgroundColor: Color.white,
    borderWidth: Size.border,
    borderColor: Color.border,
    ...Shadow.card,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  heroMeta: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  percent: {
    fontSize: FontSize.xxl + Spacing.sm,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  overall: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  overallLabel: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  total: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  gradeBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.lg,
    backgroundColor: Color.successSoft,
  },
  gradeText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.successText,
  },
  subject: {
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  subjectTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  subjectName: {
    flex: 1,
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  score: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  remark: {
    fontSize: FontSize.md - 1,
    lineHeight: FontSize.md + Spacing.xs - 2,
    color: Color.textPrimary,
    fontStyle: 'italic',
  },
  remarkBy: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  acknowledged: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    justifyContent: 'center',
  },
  acknowledgedText: {
    fontSize: FontSize.sm,
    color: Color.successText,
  },
  sheetLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs - 2,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
  },
  chipSelected: {
    borderColor: Color.primary,
    backgroundColor: Color.primary,
  },
  chipText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Color.textPrimary,
  },
  chipTextSelected: {
    color: Color.white,
  },
});
