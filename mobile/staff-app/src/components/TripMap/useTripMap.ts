import { useEffect, useMemo, useRef, useState } from 'react';

import { tripMapHtml, tripMapUpdateScript } from '@/utils/tripMapHtml';
import type { TripMapBus, TripMapStop } from '@/utils/types';

import type { MapWebViewHandle } from './types';

/** The page is built once per route; bus moves are sent into it, so the map never reloads or flickers. */
export const useTripMap = (path: [number, number][], stops: TripMapStop[], bus: TripMapBus, labelIndex: number) => {
  const webRef = useRef<MapWebViewHandle>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const firstBus = useRef(bus);
  const stopsKey = stops.map((s) => `${s.name}|${s.isMyStop ? 1 : 0}`).join(',');

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => tripMapHtml(path, stops, firstBus.current, labelIndex), [path, stopsKey, labelIndex]);

  useEffect(() => {
    if (!loading) webRef.current?.injectJavaScript(tripMapUpdateScript(bus));
  }, [bus, loading]);

  return {
    // Callback ref: react-native-webview's declared ref type does not match a plain object ref.
    setWebRef: (instance: unknown) => {
      webRef.current = instance as MapWebViewHandle | null;
    },
    html,
    loading,
    failed,
    onLoadEnd: () => setLoading(false),
    onError: () => {
      setLoading(false);
      setFailed(true);
    },
  };
};
