import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Color.canvas,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    backgroundColor: Color.primaryFaint,
  },
  bannerText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Color.primaryDark,
  },
  list: {
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  day: {
    alignSelf: 'center',
    marginVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxxs + 1,
    borderRadius: Radius.pill,
    backgroundColor: Color.sunken,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
    overflow: 'hidden',
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radius.lg,
    gap: Spacing.xxxs,
  },
  mine: {
    alignSelf: 'flex-end',
    backgroundColor: Color.primary,
    borderBottomRightRadius: Radius.sm - 2,
  },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: Color.white,
    borderWidth: Size.border,
    borderColor: Color.border,
    borderBottomLeftRadius: Radius.sm - 2,
  },
  text: {
    fontSize: FontSize.md - 1,
    lineHeight: FontSize.md + Spacing.xxs + 1,
  },
  textMine: {
    color: Color.white,
  },
  textTheirs: {
    color: Color.textPrimary,
  },
  time: {
    alignSelf: 'flex-end',
    fontSize: FontSize.xxs,
  },
  timeMine: {
    color: Color.white,
    opacity: 0.8,
  },
  timeTheirs: {
    color: Color.textMuted,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs,
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
    backgroundColor: Color.white,
  },
  input: {
    flex: 1,
    minHeight: Size.searchHeight,
    maxHeight: Size.searchHeight * 3,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    borderRadius: Radius.xl,
    backgroundColor: Color.sunken,
    fontSize: FontSize.md - 1,
    color: Color.textPrimary,
  },
  send: {
    width: Size.searchHeight,
    height: Size.searchHeight,
    borderRadius: Radius.pill,
    backgroundColor: Color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    backgroundColor: Color.borderStrong,
  },
});
