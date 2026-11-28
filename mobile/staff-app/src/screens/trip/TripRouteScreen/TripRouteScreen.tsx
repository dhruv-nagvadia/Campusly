import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import TripMap from '@/components/TripMap';

import { styles } from './styles';
import { useTripRouteScreen } from './useTripRouteScreen';

const TripRouteScreen = () => {
  const { trip, mapHeight, mapStops, bus, rows, nextName, nextEta, summary, toSchool, waitingStudents, isLoading, errorMessage, onRefresh, onNavigate } =
    useTripRouteScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !trip || !bus) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      {/* The map stays still; only the details scroll, so dragging the map never scrolls the page. */}
      <View style={styles.mapWrap}>
        <TripMap path={trip.path} stops={mapStops} bus={bus} labelIndex={trip.currentIndex + 1} height={mapHeight} />
      </View>
      <ScrollView contentContainerStyle={styles.details}>

      <Card>
        <View style={styles.top}>
          <IconCircle icon="bus" tone="warning" shape="square" />
          <View style={styles.topText}>
            <Text style={styles.route}>{trip.routeLabel}</Text>
            <Text style={styles.meta}>{summary}</Text>
          </View>
          <Pill label={trip.finished ? 'Completed' : 'On route'} tone={trip.finished ? 'success' : 'info'} />
        </View>
        {!trip.finished ? (
          <>
            <View style={styles.next}>
              <View style={styles.nextBox}>
                <Text style={styles.nextLabel}>Next stop</Text>
                <Text style={styles.nextValue} numberOfLines={1}>
                  {nextName}
                </Text>
              </View>
              <View style={styles.nextBox}>
                <Text style={styles.nextLabel}>Reach in</Text>
                <Text style={styles.nextValue}>{nextEta}</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              {toSchool} · {waitingStudents} students still to pick up
            </Text>
            <AppButton title="Navigate to next stop" icon="navigate" onPress={onNavigate} />
          </>
        ) : null}
      </Card>

      <SectionHeader title="All stops" />
      <Card>
        {rows.map((row) => (
          <View key={row.id} style={styles.stop}>
            <View style={styles.rail}>
              <View style={[styles.number, row.status === 'done' && styles.numberDone, row.status === 'current' && styles.numberCurrent]}>
                <Text style={[styles.numberText, row.status === 'done' && styles.numberTextDone]}>{row.index}</Text>
              </View>
              {!row.isLast ? <View style={[styles.line, row.status === 'done' && styles.lineDone]} /> : null}
            </View>
            <View style={styles.stopBody}>
              <View style={styles.stopText}>
                <Text style={[styles.stopName, row.status === 'done' && styles.stopDone]}>{row.name}</Text>
                <Text style={styles.meta}>{row.isLast ? 'Drop at school' : `${row.students} students`}</Text>
              </View>
              {row.status === 'current' ? <Pill label="Bus here" tone="warning" /> : null}
              <Text style={styles.time}>{row.time}</Text>
            </View>
          </View>
        ))}
      </Card>
      <Text style={styles.note}>Map © OpenStreetMap contributors © CARTO · demo route</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

export default TripRouteScreen;
