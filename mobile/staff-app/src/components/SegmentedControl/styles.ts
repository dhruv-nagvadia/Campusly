import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: Spacing.xxs,
    borderRadius: Radius.lg,
    backgroundColor: Color.sunken,
    gap: Spacing.xxs,
  },
  segment: {
    flex: 1,
    height: Size.segmentHeight,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  selected: {
    backgroundColor: Color.white,
    borderWidth: Size.border,
    borderColor: Color.border,
    shadowColor: Color.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  label: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.textSecondary,
  },
  selectedLabel: {
    color: Color.primary,
  },
});
