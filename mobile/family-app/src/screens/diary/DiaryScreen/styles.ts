import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  heading: {
    marginTop: Spacing.xs,
    fontSize: FontSize.section,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dueText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  title: {
    fontSize: FontSize.md + 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  titleDone: {
    color: Color.textSecondary,
    textDecorationLine: 'line-through',
  },
  details: {
    fontSize: FontSize.base,
    lineHeight: FontSize.base + Spacing.xs - 2,
    color: Color.textSecondary,
  },
  attachment: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    backgroundColor: Color.sunken,
  },
  attachmentText: {
    fontSize: FontSize.sm,
    color: Color.textPrimary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footer: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs - 2,
    borderRadius: Radius.md,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
    backgroundColor: Color.white,
  },
  doneButtonActive: {
    borderColor: Color.successBorder,
    backgroundColor: Color.successSoft,
  },
  doneLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  doneLabelActive: {
    color: Color.successText,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginHorizontal: -Spacing.md,
    marginTop: -Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Color.primaryFaint,
  },
  noteTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.primaryDark,
  },
  noteText: {
    fontSize: FontSize.md - 1,
    lineHeight: FontSize.md + Spacing.xs - 2,
    color: Color.textPrimary,
  },
  reply: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.primary,
  },
  empty: {
    flex: 1,
    minHeight: Size.iconBoxLg * 4,
  },
});
