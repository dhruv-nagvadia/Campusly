import { useMemo } from 'react';
import { Linking, useWindowDimensions } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetTripQuery } from '@/redux/api/trip/tripApi';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { TripMapBus, TripMapStop } from '@/utils/types';

import type { RouteStopRow } from './types';

/** Share of the screen height the map takes; the details scroll below it. */
const MAP_SHARE = 0.45;

export const useTripRouteScreen = () => {
  const toast = useToast();
  const { height } = useWindowDimensions();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetTripQuery();

  const mapStops: TripMapStop[] = useMemo(() => (data?.stops ?? []).map((s) => ({ name: s.name, time: s.scheduledAt, lat: s.lat, lng: s.lng })), [data]);
  const bus: TripMapBus | null = useMemo(() => {
    const stop = data?.stops[data.currentIndex];
    if (!data || !stop) return null;
    return { point: [stop.lat, stop.lng], pathIndex: data.stopPathIndex[data.currentIndex] ?? 0, doneUpTo: data.currentIndex - 1 };
  }, [data]);
  const rows: RouteStopRow[] = (data?.stops ?? []).map((s, index, all) => ({
    id: s.id,
    index: index + 1,
    name: s.name,
    time: s.scheduledAt,
    students: s.students,
    status: s.status,
    isLast: index === all.length - 1,
  }));

  const next = data ? data.stops[data.currentIndex + 1] : undefined;
  const minutesPerStop = data ? Math.round(data.durationMinutes / (data.stops.length - 1)) : 0;
  const stopsLeft = data ? data.stops.length - 1 - data.currentIndex : 0;
  const waiting = data ? data.stops.slice(data.currentIndex).reduce((sum, s) => sum + s.students, 0) - data.onBoard + data.studentsAtStop.filter((s) => s.status !== 'waiting').length : 0;

  const onNavigate = async () => {
    if (!next) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${next.lat},${next.lng}&travelmode=driving`;
    try {
      await Linking.openURL(url);
    } catch {
      toast('Could not open the maps app', 'danger');
    }
  };

  return {
    trip: data,
    mapHeight: Math.round(height * MAP_SHARE),
    mapStops,
    bus,
    rows,
    nextName: next?.name ?? 'Demo School Bopal',
    nextEta: next ? `${minutesPerStop} min` : '—',
    summary: data ? `${data.distanceKm} km · ${data.durationMinutes} min · ${data.stops.length} stops` : '',
    toSchool: `${stopsLeft * minutesPerStop} min to school`,
    waitingStudents: Math.max(0, waiting),
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onNavigate,
  };
};
