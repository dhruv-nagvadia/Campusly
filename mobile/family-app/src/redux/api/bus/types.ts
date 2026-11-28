export type StopStatus = 'done' | 'current' | 'upcoming';

export interface BusStop {
  id: string;
  name: string;
  /** Scheduled time, "7:42 am". */
  time: string;
  status: StopStatus;
  isMyStop: boolean;
  lat: number;
  lng: number;
}

export interface BusDriver {
  name: string;
  initials: string;
  mobile: string;
}

export interface BusLive {
  routeName: string;
  tripLabel: string;
  vehicleNumber: string;
  driver: BusDriver;
  stops: BusStop[];
  /** Road path of the route, [latitude, longitude] points (static demo route). */
  path: [number, number][];
  /** Where the bus is now, [latitude, longitude]. */
  busPoint: [number, number];
  /** Index in path of the last point the bus has passed. */
  pathIndex: number;
  distanceKm: number;
  /** 0 to 1 along the route. */
  progress: number;
  /** Minutes until the bus reaches the family's stop. */
  etaMinutes: number;
  onTime: boolean;
  alertBeforeMinutes: number;
  updatedAt: string;
}
