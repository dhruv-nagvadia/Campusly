import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size } from '@/utils/Theme';

export const styles = StyleSheet.create({
  circle: {
    width: Size.avatar,
    height: Size.avatar,
    borderRadius: Radius.pill,
    backgroundColor: Color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: Color.primaryDark,
  },
});
