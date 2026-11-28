import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  sender: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  when: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  title: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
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
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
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
  attachmentSize: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  prompt: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  deadline: {
    fontSize: FontSize.sm,
    color: Color.warningText,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.border,
  },
  optionSelected: {
    borderWidth: Size.border + 1,
    borderColor: Color.primary,
    backgroundColor: Color.primaryFaint,
  },
  optionText: {
    flex: 1,
    fontSize: FontSize.md - 1,
    color: Color.textPrimary,
  },
  answered: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  answeredText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  answer: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.successText,
  },
  note: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
