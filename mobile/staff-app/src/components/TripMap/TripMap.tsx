import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { TripMapProps } from './types';
import { useTripMap } from './useTripMap';

/** Real map (OpenStreetMap) with the route, stops and the bus. Pinch to zoom; tap a stop for its name. */
const TripMap = ({ path, stops, bus, labelIndex, height }: TripMapProps) => {
  const { setWebRef, html, loading, failed, onLoadEnd, onError } = useTripMap(path, stops, bus, labelIndex);
  return (
    <View style={[styles.frame, { height }]} accessibilityLabel="Route map">
      <WebView
        ref={setWebRef}
        style={styles.web}
        originWhitelist={['*']}
        source={{ html }}
        onLoadEnd={onLoadEnd}
        onError={onError}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        nestedScrollEnabled
        setBuiltInZoomControls={false}
        javaScriptEnabled
        domStorageEnabled
      />
      {loading || failed ? (
        <View style={styles.overlay}>
          {failed ? <Ionicons name="cloud-offline-outline" size={Size.iconLg} color={Color.textMuted} /> : <ActivityIndicator color={Color.primary} />}
          <Text style={styles.overlayText}>{failed ? 'The map needs internet. The stop list below still works.' : 'Loading map…'}</Text>
        </View>
      ) : null}
    </View>
  );
};

export default TripMap;
