export type StopStatus = 'done' | 'current' | 'upcoming';
export type RiderStatus = 'waiting' | 'picked' | 'absent';

export interface TripStop {
  id: string;
  name: string;
  scheduledAt: string;
  status: StopStatus;
  students: number;
  lat: number;
  lng: number;
}

export interface TripStudent {
  id: string;
  name: string;
  initials: string;
  classLabel: string;
  status: RiderStatus;
}

/** [latitude, longitude] */
export type LatLng = [number, number];

export interface Trip {
  routeLabel: string;
  /** The road path the bus follows, from the first stop to school (static demo route). */
  path: LatLng[];
  /** Index in path of each stop, so the driven part can be drawn up to the current stop. */
  stopPathIndex: number[];
  distanceKm: number;
  durationMinutes: number;
  busLabel: string;
  stops: TripStop[];
  currentIndex: number;
  studentsAtStop: TripStudent[];
  onBoard: number;
  absentToday: number;
  totalStudents: number;
  papersValidTill: string;
  finished: boolean;
  sosSentAt: string | null;
}

export interface MarkRiderBody {
  studentId: string;
  status: RiderStatus;
}
