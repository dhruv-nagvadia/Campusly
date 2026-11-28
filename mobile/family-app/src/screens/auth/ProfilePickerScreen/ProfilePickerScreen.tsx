import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { ProfilePickerScreenProps } from './types';
import { useProfilePickerScreen } from './useProfilePickerScreen';

const ProfilePickerScreen = (props: ProfilePickerScreenProps) => {
  const { profiles, pendingId, onSelect } = useProfilePickerScreen(props);

  return (
    <ScreenContainer edges={['bottom']}>
      <Text style={styles.title}>Who is using the app?</Text>
      <Text style={styles.subtitle}>This mobile number opens more than one profile. Choose yours.</Text>

      <View style={styles.list}>
        {profiles.map((profile) => {
          const tone = profile.role === 'parent' ? 'info' : 'purple';
          return (
            <Pressable
              key={profile.id}
              accessibilityRole="button"
              accessibilityLabel={`Continue as ${profile.name}, ${profile.roleLabel}`}
              disabled={pendingId !== null}
              onPress={() => onSelect(profile.id)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={[styles.avatar, { backgroundColor: Tone[tone].soft }]}>
                <Text style={[styles.initials, { color: Tone[tone].solid }]}>{profile.initials}</Text>
              </View>
              <View style={styles.text}>
                <Text style={styles.name}>{profile.name}</Text>
                <Text style={styles.meta}>{profile.detail}</Text>
                <Pill label={profile.roleLabel} tone={tone} />
              </View>
              {pendingId === profile.id ? (
                <ActivityIndicator color={Color.primary} />
              ) : (
                <Ionicons name="chevron-forward" size={Size.icon} color={Color.textMuted} />
              )}
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>You can switch profiles later from More.</Text>
    </ScreenContainer>
  );
};

export default ProfilePickerScreen;
