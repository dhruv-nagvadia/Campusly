import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Color.canvas,
  },
  mapWrap: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
  },
  details: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  topText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  route: {
    fontSize: FontSize.md + 1,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  meta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  next: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  nextBox: {
    flex: 1,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    gap: Spacing.xxxs,
    backgroundColor: Color.sunken,
  },
  nextLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  nextValue: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  stop: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  rail: {
    width: Size.iconLg - 4,
    alignItems: 'center',
  },
  number: {
    width: Size.iconLg - 4,
    height: Size.iconLg - 4,
    borderRadius: Radius.pill,
    borderWidth: 2,
    borderColor: Color.primary,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberDone: {
    backgroundColor: Color.primary,
  },
  numberCurrent: {
    borderColor: Color.warning,
    backgroundColor: Color.warningSoft,
  },
  numberText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  numberTextDone: {
    color: Color.white,
  },
  line: {
    flex: 1,
    width: 2,
    marginVertical: Spacing.xxxs,
    backgroundColor: Color.border,
  },
  lineDone: {
    backgroundColor: Color.primary,
  },
  stopBody: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingBottom: Spacing.md,
  },
  stopText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  stopName: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  stopDone: {
    color: Color.textMuted,
  },
  time: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  note: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
    textAlign: 'center',
  },
});
