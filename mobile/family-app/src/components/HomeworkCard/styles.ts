import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  due: {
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
    gap: Spacing.sm,
  },
  footer: {
    flex: 1,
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
});
