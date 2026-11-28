import type { TripMapBus, TripMapStop } from '@/utils/types';

export interface TripMapProps {
  /** [latitude, longitude] points of the road path. */
  path: [number, number][];
  stops: TripMapStop[];
  bus: TripMapBus;
  /** Stop that always shows its name. */
  labelIndex: number;
  height: number;
}

/** The one WebView method the map uses: send JavaScript into the page. */
export interface MapWebViewHandle {
  injectJavaScript: (script: string) => void;
}
