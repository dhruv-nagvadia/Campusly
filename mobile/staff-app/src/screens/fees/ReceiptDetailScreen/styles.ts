import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  paper: {
    borderRadius: Radius.xl,
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.white,
    overflow: 'hidden',
  },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Color.primary,
  },
  logo: {
    width: Size.iconBox,
    height: Size.iconBox,
    borderRadius: Radius.md,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  school: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Color.white,
  },
  schoolSub: {
    fontSize: FontSize.xs,
    color: Color.white,
    opacity: 0.85,
  },
  body: {
    padding: Spacing.md,
    gap: Spacing.xxs,
  },
  stamp: {
    alignSelf: 'flex-start',
    marginBottom: Spacing.xs,
  },
  sectionTitle: {
    marginTop: Spacing.sm,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  footer: {
    padding: Spacing.md,
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
    borderStyle: 'dashed',
    fontSize: FontSize.xs,
    color: Color.textMuted,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
  },
});
