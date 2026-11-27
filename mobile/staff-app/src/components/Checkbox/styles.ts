import { StyleSheet } from 'react-native';

import { Color, Radius, Size } from '@/utils/Theme';

export const styles = StyleSheet.create({
  box: {
    width: Size.icon + 2,
    height: Size.icon + 2,
    borderRadius: Radius.sm,
    borderWidth: Size.border + 1,
    borderColor: Color.borderStrong,
    backgroundColor: Color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: {
    borderColor: Color.primary,
    backgroundColor: Color.primary,
  },
});
