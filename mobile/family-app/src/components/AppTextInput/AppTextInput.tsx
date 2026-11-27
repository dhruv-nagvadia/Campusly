import React from 'react';
import { Text, TextInput, View } from 'react-native';

import { Color } from '@/utils/Theme';

import { styles } from './styles';
import type { AppTextInputProps } from './types';

const AppTextInput = ({ label, error, hint, prefix, ...inputProps }: AppTextInputProps) => (
  <View style={styles.wrapper}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.field, error ? styles.fieldError : null]}>
      {prefix ? (
        <View style={styles.prefixBox}>
          <Text style={styles.prefix}>{prefix}</Text>
        </View>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={Color.textMuted}
        style={styles.input}
        {...inputProps}
      />
    </View>
    {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
  </View>
);

export default AppTextInput;
