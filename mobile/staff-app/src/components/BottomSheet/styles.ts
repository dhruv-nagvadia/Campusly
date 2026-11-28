import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Color.scrim,
  },
  sheet: {
    backgroundColor: Color.white,
    borderTopLeftRadius: Radius.xl + Spacing.xs,
    borderTopRightRadius: Radius.xl + Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    gap: Spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: Radius.pill,
    backgroundColor: Color.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  title: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
});
