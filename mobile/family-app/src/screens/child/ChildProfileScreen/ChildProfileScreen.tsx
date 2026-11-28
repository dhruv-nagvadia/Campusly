import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import KeyValueRow from '@/components/KeyValueRow';
import QuickAction from '@/components/QuickAction';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useChildProfileScreen } from './useChildProfileScreen';

const ChildProfileScreen = () => {
  const { child, facts, guardians, isLoading, errorMessage, onRetry, onOpenAttendance, onOpenResults, onOpenBus, onRequestChange, onCall } =
    useChildProfileScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !child) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{child.initials}</Text>
        </View>
        <Text style={styles.name}>{child.name}</Text>
        <Text style={styles.classLine}>
          {child.classLabel} · Roll {child.roll}
        </Text>
      </View>

      <View style={styles.actions}>
        <QuickAction label="Attendance" icon="calendar-outline" tone="success" onPress={onOpenAttendance} />
        <QuickAction label="Results" icon="ribbon-outline" tone="warning" onPress={onOpenResults} />
        <QuickAction label="School bus" icon="bus-outline" tone="info" onPress={onOpenBus} />
      </View>

      <SectionHeader title="Details" />
      <Card>
        {facts.map((fact, index) => (
          <KeyValueRow key={fact.label} label={fact.label} value={fact.value} divider={index > 0} />
        ))}
      </Card>

      <SectionHeader title="Teachers" />
      <Card>
        {child.teachers.map((t, index) => (
          <KeyValueRow key={t.subject} label={t.subject} value={t.teacher} divider={index > 0} />
        ))}
      </Card>

      <SectionHeader title="Parents and guardians" />
      <Card padded={false}>
        {guardians.map((g, index) => (
          <View key={g.mobile} style={[styles.guardian, index > 0 && styles.divider]}>
            <Avatar initials={g.name.split(' ').map((w) => w[0]).join('')} />
            <View style={styles.guardianText}>
              <Text style={styles.guardianName}>{g.name}</Text>
              <Text style={styles.meta}>
                {g.relation} · {g.phone}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Call ${g.name}`} onPress={() => onCall(g.mobile)} style={styles.call}>
              <Ionicons name="call" size={Size.iconSm + 2} color={Color.success} />
            </Pressable>
          </View>
        ))}
      </Card>

      <Card accent="danger">
        <View style={styles.medical}>
          <IconCircle icon="medkit-outline" tone="danger" />
          <Text style={styles.medicalText}>{child.medicalNote}</Text>
        </View>
      </Card>

      <Text accessibilityRole="button" style={styles.change} onPress={onRequestChange}>
        Something wrong? Ask the school to correct it
      </Text>
    </ScreenContainer>
  );
};

export default ChildProfileScreen;
