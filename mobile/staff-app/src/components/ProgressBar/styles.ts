import { StyleSheet } from 'react-native';

import { Color, Radius } from '@/utils/Theme';

export const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: Radius.pill,
    backgroundColor: Color.sunken,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
});
