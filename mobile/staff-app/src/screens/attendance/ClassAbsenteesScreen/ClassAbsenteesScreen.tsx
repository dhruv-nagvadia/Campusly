import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ClassAbsenteesScreenProps } from './types';
import { useClassAbsenteesScreen } from './useClassAbsenteesScreen';

const ClassAbsenteesScreen = (props: ClassAbsenteesScreenProps) => {
  const { item, absentees, isLoading, errorMessage, onRetry, onCall, onNotifyAll } = useClassAbsenteesScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !item) return <StateView status="error" message={errorMessage ?? 'Class not found.'} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <Card>
        <Text style={styles.big}>
          {item.present} / {item.total} present
        </Text>
        <Text style={styles.meta}>Class teacher: {item.teacher}</Text>
      </Card>
      {absentees.length === 0 ? (
        <StateView status="empty" title="Everyone is here" message="No student is absent in this class today." icon="happy-outline" inline />
      ) : (
        <>
          <Card padded={false}>
            {absentees.map((a, index) => (
              <View key={a.id} style={[styles.row, index > 0 && styles.divider]}>
                <Avatar initials={a.name.split(' ').map((w) => w[0]).join('')} />
                <View style={styles.text}>
                  <Text style={styles.name}>
                    {a.name} · Roll {a.roll}
                  </Text>
                  <Text style={styles.meta}>
                    {a.parentName} · {a.phone}
                  </Text>
                  {a.reason ? <Pill label={a.reason} tone="info" /> : <Pill label="No reason given" tone="warning" />}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Call ${a.parentName}`} onPress={() => onCall(a.parentMobile)} style={styles.call}>
                  <Ionicons name="call" size={Size.iconSm + 2} color={Color.success} />
                </Pressable>
              </View>
            ))}
          </Card>
          <AppButton title="Send absence SMS to all" variant="secondary" icon="chatbox-ellipses-outline" onPress={onNotifyAll} />
        </>
      )}
    </ScreenContainer>
  );
};

export default ClassAbsenteesScreen;
