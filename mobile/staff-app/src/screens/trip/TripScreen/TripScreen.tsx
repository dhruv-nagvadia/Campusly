import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import BottomSheet from '@/components/BottomSheet';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useTripScreen } from './useTripScreen';

const TripScreen = () => {
  const {
    trip,
    current,
    nextName,
    stopLine,
    progress,
    waiting,
    papers,
    sosLine,
    markingId,
    sosOpen,
    isMoving,
    isSending,
    isLoading,
    refreshing,
    errorMessage,
    onRefresh,
    onMark,
    onNext,
    onOpenRoute,
    onOpenSos,
    onCloseSos,
    onSos,
  } = useTripScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !trip || !current) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={onRefresh}
      footer={
        <View style={styles.rowText}>
          <AppButton
            title={trip.finished ? 'Trip complete' : `Reached ${nextName}`}
            icon={trip.finished ? 'checkmark-done' : 'navigate'}
            onPress={onNext}
            disabled={trip.finished}
            loading={isMoving}
          />
        </View>
      }
    >
      <View style={styles.header}>
        <Text style={styles.route}>{trip.routeLabel}</Text>
        <Text style={styles.headerMeta}>
          {trip.busLabel} · {stopLine}
        </Text>
        <View style={styles.trackWrap}>
          <View style={styles.track} />
          <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{trip.onBoard}</Text>
            <Text style={styles.statLabel}>On board</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{trip.absentToday}</Text>
            <Text style={styles.statLabel}>Absent</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{trip.totalStudents}</Text>
            <Text style={styles.statLabel}>On route</Text>
          </View>
        </View>
      </View>

      <AppButton title="View route on map" variant="secondary" icon="map-outline" onPress={onOpenRoute} />

      <Card accent={trip.finished ? 'success' : 'info'}>
        <Text style={styles.nowLabel}>{trip.finished ? 'ARRIVED' : 'NOW AT'}</Text>
        <View style={styles.nowRow}>
          <IconCircle icon={trip.finished ? 'school' : 'location'} tone={trip.finished ? 'success' : 'info'} />
          <View style={styles.nowText}>
            <Text style={styles.stopName}>{current.name}</Text>
            <Text style={styles.meta}>
              Scheduled {current.scheduledAt}
              {trip.finished ? '' : ` · ${waiting} to pick up`}
            </Text>
          </View>
        </View>
      </Card>

      {!trip.finished && trip.studentsAtStop.length > 0 ? (
        <>
          <SectionHeader title="Students at this stop" />
          <Card padded={false}>
            {trip.studentsAtStop.map((student, index) => (
              <View key={student.id} style={[styles.row, index > 0 && styles.divider]}>
                <Avatar initials={student.initials} />
                <View style={styles.rowText}>
                  <Text style={styles.name}>{student.name}</Text>
                  <Text style={styles.meta}>{student.classLabel}</Text>
                </View>
                {markingId === student.id ? (
                  <Pill label="Saving…" tone="neutral" />
                ) : (
                  <View style={styles.toggles}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: student.status === 'picked' }}
                      onPress={() => onMark(student.id, 'picked')}
                      style={[styles.toggle, student.status === 'picked' && styles.toggleOn]}
                    >
                      <Text style={[styles.toggleText, student.status === 'picked' && styles.toggleTextOn]}>Picked up</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: student.status === 'absent' }}
                      onPress={() => onMark(student.id, 'absent')}
                      style={[styles.toggle, student.status === 'absent' && styles.toggleAbsent]}
                    >
                      <Text style={[styles.toggleText, student.status === 'absent' && styles.toggleTextOn]}>Absent</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Pressable accessibilityRole="button" accessibilityLabel="SOS, alert the school" onPress={onOpenSos} style={styles.sos}>
        <Ionicons name="warning" size={Size.icon} color={Color.danger} />
        <Text style={styles.sosText}>SOS · Alert the school</Text>
      </Pressable>
      {sosLine ? <Text style={styles.meta}>{sosLine}</Text> : null}

      <View style={styles.papers}>
        <Ionicons name="shield-checkmark" size={Size.iconSm + 2} color={Color.success} />
        <Text style={styles.papersText}>{papers}</Text>
      </View>

      <BottomSheet visible={sosOpen} title="Send SOS?" subtitle="Use this only in an emergency" onClose={onCloseSos}>
        <Text style={styles.sheetText}>The Principal and the transport desk get an alert with the bus location and will call you at once.</Text>
        <View style={styles.sheetActions}>
          <View style={styles.sheetAction}>
            <AppButton title="Cancel" variant="secondary" onPress={onCloseSos} />
          </View>
          <View style={styles.sheetAction}>
            <AppButton title="Send SOS" variant="danger" icon="warning" onPress={onSos} loading={isSending} />
          </View>
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
};

export default TripScreen;
