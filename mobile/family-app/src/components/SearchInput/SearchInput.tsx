import React from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { SearchInputProps } from './types';

const SearchInput = ({ value, onChangeText, placeholder }: SearchInputProps) => (
  <View style={styles.field}>
    <Ionicons name="search-outline" size={Size.iconSm + 2} color={Color.textMuted} />
    <TextInput
      accessibilityLabel={placeholder}
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={Color.textMuted}
      returnKeyType="search"
      autoCorrect={false}
    />
    {value ? (
      <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} hitSlop={8}>
        <Ionicons name="close-circle" size={Size.iconSm + 2} color={Color.textMuted} />
      </Pressable>
    ) : null}
  </View>
);

export default SearchInput;
