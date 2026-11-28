import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  title: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  details: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md + Spacing.sm - 2,
    color: Color.textPrimary,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  sectionTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  step: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stepNumber: {
    width: Size.iconLg - 4,
    height: Size.iconLg - 4,
    borderRadius: Radius.pill,
    backgroundColor: Color.primarySoft,
    textAlign: 'center',
    lineHeight: Size.iconLg - 4,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Color.primary,
    overflow: 'hidden',
  },
  stepText: {
    flex: 1,
    fontSize: FontSize.md - 1,
    lineHeight: FontSize.md + Spacing.xs - 2,
    color: Color.textPrimary,
  },
  attachment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  attachmentText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  attachmentName: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  spacer: {
    flex: 1,
  },
});
