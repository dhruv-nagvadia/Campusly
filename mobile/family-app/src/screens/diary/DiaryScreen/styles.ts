import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  heading: {
    marginTop: Spacing.xs,
    fontSize: FontSize.section,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
});
