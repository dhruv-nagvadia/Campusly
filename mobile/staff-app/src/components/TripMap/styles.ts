import { StyleSheet } from 'react-native';

import { Color, FontSize, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  frame: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: Size.border,
    borderColor: Color.border,
    backgroundColor: Color.mapLand,
  },
  web: {
    flex: 1,
    backgroundColor: Color.mapLand,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Color.mapLand,
  },
  overlayText: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
});
