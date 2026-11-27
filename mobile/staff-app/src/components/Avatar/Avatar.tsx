import React from 'react';
import { Text, View } from 'react-native';

import { styles } from './styles';
import type { AvatarProps } from './types';

const Avatar = ({ initials }: AvatarProps) => (
  <View style={styles.circle}>
    <Text style={styles.text}>{initials}</Text>
  </View>
);

export default Avatar;
