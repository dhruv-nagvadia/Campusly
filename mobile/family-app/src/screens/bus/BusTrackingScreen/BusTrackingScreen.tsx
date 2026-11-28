import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import Pill from '@/components/Pill';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import TripMap from '@/components/TripMap';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useBusTrackingScreen } from './useBusTrackingScreen';

const BusTrackingScreen = () => {
  const { bus, mapBus, mapStops, myIndex, mapHeight, stops, nextStopName, myStopName, updatedAt, isLoading, errorMessage, onRetry, onCallDriver } =
    useBusTrackingScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !bus || !mapBus) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      {/* The map stays still; only the details scroll, so dragging the map never scrolls the page. */}
      <View style={styles.mapWrap}>
        <TripMap path={bus.path} stops={mapStops} bus={mapBus} labelIndex={myIndex} height={mapHeight} />
        <View style={styles.live}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.details}>
        <View style={styles.panel}>
          <View style={styles.etaRow}>
            <View style={styles.etaText}>
              <Text style={styles.eta}>Arriving in {bus.etaMinutes} min</Text>
              <Text style={styles.meta}>Next stop: {nextStopName}</Text>
            </View>
            <Pill label={bus.onTime ? 'On time' : 'Running late'} tone={bus.onTime ? 'success' : 'warning'} />
          </View>
          <View style={styles.divider} />
          <View style={styles.driver}>
            <Avatar initials={bus.driver.initials} />
            <View style={styles.driverText}>
              <Text style={styles.driverName}>{bus.driver.name} · Driver</Text>
              <Text style={styles.meta}>
                {bus.routeName} · {bus.vehicleNumber}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Call ${bus.driver.name}`} onPress={onCallDriver} style={styles.call}>
              <Ionicons name="call" size={Size.icon} color={Color.success} />
            </Pressable>
          </View>
          <View style={styles.alert}>
            <Ionicons name="notifications-outline" size={Size.iconSm + 2} color={Color.warning} />
            <Text style={styles.alertText}>We will alert you {bus.alertBeforeMinutes} min before the bus reaches {myStopName}</Text>
          </View>
        </View>

        <SectionHeader title={`${bus.tripLabel} · ${bus.distanceKm} km`} />
        <Card>
          {stops.map((stop) => (
            <View key={stop.id} style={styles.stop}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.railDot,
                    stop.status === 'done' && styles.railDotDone,
                    stop.status === 'current' && styles.railDotCurrent,
                    stop.isMyStop && styles.railDotMine,
                  ]}
                />
                {!stop.isLast ? <View style={[styles.railLine, stop.status === 'done' && styles.railLineDone]} /> : null}
              </View>
              <View style={styles.stopText}>
                <Text style={[styles.stopName, stop.isMyStop && styles.stopNameMine, stop.status === 'done' && styles.stopNameDone]}>
                  {stop.name}
                  {stop.isMyStop ? '  · Your stop' : ''}
                </Text>
                <Text style={styles.stopTime}>{stop.time}</Text>
              </View>
            </View>
          ))}
        </Card>
        <Text style={styles.updated}>{updatedAt} · Map © OpenStreetMap © CARTO</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

export default BusTrackingScreen;
