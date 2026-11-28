import type { RiderState } from '@/mock/types';

/**
 * Route 3, the same route the Family app tracks. Stops sit on real roads in the Bopal / Thaltej area;
 * the school position is a demo location near S G Highway.
 * Riders other than Aarav Sharma are generated names. */
export const TRIP_STOPS = [
  { id: 'st_1', name: 'Ghuma Gam', lat: 23.0372, lng: 72.4461, scheduledAt: '6:55 am' },
  { id: 'st_2', name: 'Bopal Crossroads', lat: 23.0333, lng: 72.4637, scheduledAt: '7:01 am' },
  { id: 'st_3', name: 'Sterling City', lat: 23.0354, lng: 72.4752, scheduledAt: '7:07 am' },
  { id: 'st_4', name: 'South Bopal', lat: 23.0235, lng: 72.4738, scheduledAt: '7:13 am' },
  { id: 'st_5', name: 'Ambli Road', lat: 23.0305, lng: 72.4891, scheduledAt: '7:20 am' },
  { id: 'st_6', name: 'Prahladnagar Garden', lat: 23.0126, lng: 72.5088, scheduledAt: '7:27 am' },
  { id: 'st_7', name: 'Shilaj Circle', lat: 23.0563, lng: 72.4860, scheduledAt: '7:35 am' },
  { id: 'st_8', name: 'Thaltej Cross Road', lat: 23.0506, lng: 72.5101, scheduledAt: '7:42 am' },
  { id: 'st_9', name: 'Demo School Bopal', lat: 23.0472, lng: 72.5166, scheduledAt: '7:50 am' },
];


const R = (id: string, name: string, classLabel: string, stopId: string): RiderState => ({ id, name, classLabel, stopId, status: 'waiting' });

const ALL_RIDERS = (): RiderState[] => [
  R('r1', 'Ishaan Desai', 'Class 5-A', 'st_1'), R('r2', 'Myra Pandya', 'Class 3-B', 'st_1'), R('r3', 'Veer Bhagat', 'Class 7-A', 'st_1'),
  R('r4', 'Kavya Nair', 'Class 5-A', 'st_2'), R('r5', 'Om Prajapati', 'Class 2-C', 'st_2'),
  R('r6', 'Rohan Bhatt', 'Class 5-A', 'st_3'), R('r7', 'Siya Parikh', 'Class 6-A', 'st_3'), R('r8', 'Atharv Pillai', 'Class 4-B', 'st_3'),
  R('r9', 'Anika Trivedi', 'Class 5-A', 'st_4'), R('r10', 'Krish Malhotra', 'Class 8-A', 'st_4'), R('r11', 'Pari Jain', 'Class 1-A', 'st_4'),
  R('r12', 'Tara Menon', 'Class 5-A', 'st_5'), R('r13', 'Dhruv Saxena', 'Class 9-B', 'st_5'),
  R('r14', 'Aarav Sharma', 'Class 5-A', 'st_6'), R('r15', 'Anaya Joshi', 'Class 3-B', 'st_6'), R('r16', 'Kabir Shah', 'Class 7-A', 'st_6'),
  R('r17', 'Navya Reddy', 'Class 5-A', 'st_7'), R('r18', 'Yash Solanki', 'Class 10-A', 'st_7'),
  R('r19', 'Ira Bose', 'Class 5-A', 'st_8'), R('r20', 'Laksh Thakkar', 'Class 6-B', 'st_8'),
];

/** The trip starts at stop 4 (South Bopal): riders of earlier stops are on board, one was absent. */
export const TRIP_START_INDEX = 3;

export const buildRiders = (): RiderState[] => {
  const earlier = new Set(TRIP_STOPS.slice(0, TRIP_START_INDEX).map((stop) => stop.id));
  return ALL_RIDERS().map((rider) =>
    earlier.has(rider.stopId) ? { ...rider, status: rider.id === 'r5' ? 'absent' : 'picked' } : rider,
  );
};
