import { useMemo } from 'react';
import { Linking, useWindowDimensions } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetBusLiveQuery } from '@/redux/api/bus/busApi';
import { formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { TripMapBus, TripMapStop } from '@/utils/types';

import type { StopRow } from './types';

/** The bus position updates every few seconds. */
const LIVE_REFRESH_MS = 5000;
/** Share of the screen height the map takes; the details scroll below it. */
const MAP_SHARE = 0.45;

export const useBusTrackingScreen = () => {
  const toast = useToast();
  const { height } = useWindowDimensions();
  const { data, isLoading, isError, error, refetch } = useGetBusLiveQuery(undefined, { pollingInterval: LIVE_REFRESH_MS });

  const mapStops: TripMapStop[] = useMemo(
    () => (data?.stops ?? []).map((s) => ({ name: s.name, time: s.time, lat: s.lat, lng: s.lng, isMyStop: s.isMyStop })),
    // Stops never change during a trip; only their status does, and the map gets that through the bus position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.routeName],
  );
  const bus: TripMapBus | null = useMemo(
    () =>
      data
        ? { point: data.busPoint, pathIndex: data.pathIndex, doneUpTo: data.stops.filter((stop) => stop.status === 'done').length - 1 }
        : null,
    [data],
  );
  const myIndex = data?.stops.findIndex((stop) => stop.isMyStop) ?? 0;

  const stops: StopRow[] = (data?.stops ?? []).map((stop, index, all) => ({ ...stop, isLast: index === all.length - 1 }));
  const nextStop = data?.stops.find((stop) => stop.status === 'upcoming');
  const myStop = data?.stops.find((stop) => stop.isMyStop);

  const onCallDriver = async () => {
    if (!data) return;
    const url = `tel:${data.driver.mobile}`;
    try {
      await Linking.openURL(url);
    } catch {
      toast(`Call ${data.driver.name} on ${data.driver.mobile}`, 'info');
    }
  };

  return {
    bus: data,
    mapBus: bus,
    mapStops,
    myIndex,
    mapHeight: Math.round(height * MAP_SHARE),
    stops,
    nextStopName: nextStop?.name ?? 'Demo School Bopal',
    myStopName: myStop?.name ?? '',
    updatedAt: data ? `Updated ${formatTime(data.updatedAt)}` : '',
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onCallDriver,
  };
};
