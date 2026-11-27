import React from 'react';
import { Text, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { tabLabel } from '@/navigation/tabConfig';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { PlaceholderRoute } from './types';

const PlaceholderScreen = () => {
  const route = useRoute<PlaceholderRoute>();
  return (
  <View style={styles.container}>
    <Ionicons name="construct-outline" size={Size.placeholderIcon} color={Color.textMuted} />
    <Text style={styles.title}>{tabLabel(route.name)}</Text>
    <Text style={styles.text}>This screen is being designed.</Text>
  </View>
  );
};

export default PlaceholderScreen;
