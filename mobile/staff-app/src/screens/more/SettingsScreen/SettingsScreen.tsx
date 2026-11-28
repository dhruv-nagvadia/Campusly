import React from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import ListRow from '@/components/ListRow';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useSettingsScreen } from './useSettingsScreen';

const SettingsScreen = () => {
  const { language, languages, alertOptions, alerts, onChangeLanguage, onToggleAlert, onDownloadData } = useSettingsScreen();

  return (
    <ScreenContainer edges={['bottom']}>
      <SectionHeader title="Language" />
      <Card padded={false}>
        {languages.map((option, index) => {
          const selected = option.key === language;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChangeLanguage(option.key)}
              style={[styles.row, index > 0 && styles.divider]}
            >
              <View style={styles.text}>
                <Text style={styles.label}>{option.label}</Text>
                <Text style={styles.detail}>{option.detail}</Text>
              </View>
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={Size.icon} color={selected ? Color.primary : Color.borderStrong} />
            </Pressable>
          );
        })}
      </Card>
      <Text style={styles.note}>Gujarati is in preview: tabs and greetings change now, more screens follow.</Text>

      <SectionHeader title="Notifications" />
      <Card padded={false}>
        {alertOptions.map((option, index) => (
          <View key={option.key} style={[styles.row, index > 0 && styles.divider]}>
            <View style={styles.text}>
              <Text style={styles.label}>{option.label}</Text>
              <Text style={styles.detail}>{option.detail}</Text>
            </View>
            <Switch
              accessibilityLabel={`${option.label} notifications`}
              value={alerts[option.key]}
              onValueChange={() => onToggleAlert(option.key)}
              trackColor={{ true: Color.primary, false: Color.borderStrong }}
              thumbColor={Color.white}
            />
          </View>
        ))}
      </Card>

      <SectionHeader title="Privacy" />
      <Card padded={false}>
        <ListRow icon="download-outline" label="Download my data" onPress={onDownloadData} />
      </Card>
    </ScreenContainer>
  );
};

export default SettingsScreen;
