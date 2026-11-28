import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Shadow, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  headerText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  greeting: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  hero: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.xs,
    backgroundColor: Color.purple,
    ...Shadow.floating,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  heroLabel: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Color.white,
    opacity: 0.85,
  },
  heroCountdown: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxxs + 1,
    borderRadius: Radius.pill,
    backgroundColor: Color.white,
    overflow: 'hidden',
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Color.purpleText,
  },
  heroSubject: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  heroMeta: {
    fontSize: FontSize.base,
    color: Color.white,
    opacity: 0.9,
  },
  heroSyllabus: {
    marginTop: Spacing.xxs,
    fontSize: FontSize.sm,
    color: Color.white,
    opacity: 0.8,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stat: {
    flex: 1,
    padding: Spacing.sm,
    gap: Spacing.xxs,
    borderRadius: Radius.lg,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
  },
  pressed: {
    opacity: 0.8,
  },
  statValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Color.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  divider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  rowText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  rowTitle: {
    fontSize: FontSize.md - 1,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  rowMeta: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
