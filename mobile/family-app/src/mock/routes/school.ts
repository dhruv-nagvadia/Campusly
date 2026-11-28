import { dayStatus, isoDay, monthDays, YEAR_START } from '@/mock/data/attendance';
import { DEMO_TRIP_MINUTES, ROUTE } from '@/mock/data/bus';
import { ROUTE_KM, ROUTE_MINUTES, ROUTE_PATH, ROUTE_STOP_INDEX } from '@/mock/data/routePath';
import { EVENTS } from '@/mock/data/calendar';
import { CHILD_PROFILE } from '@/mock/data/misc';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import { nowIso, requireProfile } from '@/mock/session';
import type { MockHandler } from '@/mock/types';
import type { AttendanceMonth, AttendanceSummary } from '@/redux/api/attendance/types';
import type { BusLive } from '@/redux/api/bus/types';
import type { DecidePickupBody, PickupRequest } from '@/redux/api/pickup/types';
import type { ExamResult, RecheckBody, ResultSummary } from '@/redux/api/results/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The demo bus drives along the road path towards the family's stop and loops, so the map always looks live. */
export const busLive = (): BusLive => {
  const myIndex = ROUTE.stops.findIndex((stop) => 'isMyStop' in stop && stop.isMyStop);
  const myPathIndex = ROUTE_STOP_INDEX[myIndex];
  const lastPathIndex = ROUTE_PATH.length - 1;
  const loop = ((Date.now() / 60000) % DEMO_TRIP_MINUTES) / DEMO_TRIP_MINUTES;
  const position = loop * myPathIndex; // fractional index along the path
  const index = Math.floor(position);
  const t = position - index;
  const a = ROUTE_PATH[index];
  const b = ROUTE_PATH[Math.min(index + 1, lastPathIndex)];
  const passed = ROUTE_STOP_INDEX.filter((stopIndex) => stopIndex <= position).length;
  const etaMinutes = Math.max(1, Math.ceil(((myPathIndex - position) / lastPathIndex) * ROUTE_MINUTES));
  return {
    routeName: ROUTE.routeName,
    tripLabel: ROUTE.tripLabel,
    vehicleNumber: ROUTE.vehicleNumber,
    driver: ROUTE.driver,
    stops: ROUTE.stops.map((stop, i) => ({
      id: stop.id,
      name: stop.name,
      time: stop.time,
      lat: stop.lat,
      lng: stop.lng,
      status: i < passed ? 'done' : i === passed ? 'current' : 'upcoming',
      isMyStop: i === myIndex,
    })),
    path: ROUTE_PATH,
    busPoint: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
    pathIndex: index,
    distanceKm: ROUTE_KM,
    progress: position / lastPathIndex,
    etaMinutes,
    onTime: true,
    alertBeforeMinutes: ROUTE.alertBeforeMinutes,
    updatedAt: nowIso(),
  };
};

const summarise = (statuses: string[]): AttendanceSummary => {
  const count = (s: string) => statuses.filter((x) => x === s).length;
  const present = count('present');
  const late = count('late');
  const absent = count('absent');
  const schoolDays = present + late + absent;
  return {
    present,
    absent,
    late,
    holidays: count('holiday'),
    percent: schoolDays === 0 ? 100 : Math.round(((present + late) / schoolDays) * 1000) / 10,
  };
};

export const yearAttendance = (): AttendanceSummary => {
  const today = new Date();
  const statuses: string[] = [];
  for (let d = new Date(`${YEAR_START}T00:00:00`); d <= today; d.setDate(d.getDate() + 1)) {
    statuses.push(dayStatus(new Date(d), today).status);
  }
  return summarise(statuses);
};

const findResult = (id: string): ExamResult => {
  const result = db.results.find((item) => item.id === id);
  if (!result) throw new MockHttpError(404, 'This result was withdrawn.');
  return result;
};

const toSummary = ({ id, title, publishedOn, percent, grade, isNew, acknowledged }: ExamResult): ResultSummary => ({
  id, title, publishedOn, percent, grade, isNew, acknowledged,
});

export const schoolRoutes: Record<string, MockHandler> = {
  'GET /bus/live': (): BusLive => {
    requireProfile();
    return busLive();
  },
  'GET /results': (): ResultSummary[] => {
    requireProfile();
    return db.results.map(toSummary);
  },
  'GET /results/detail': (_body, params): ExamResult => {
    requireProfile();
    return findResult(params.id);
  },
  'POST /results/acknowledge': (body) => {
    requireProfile('parent');
    const result = findResult((body as { id: string }).id);
    result.acknowledged = true;
    result.acknowledgedAt = nowIso();
    result.isNew = false;
    return { ok: true };
  },
  'POST /results/recheck': (body) => {
    requireProfile('parent');
    const { id, subject, reason } = body as RecheckBody;
    const result = findResult(id);
    if (!result.subjects.some((s) => s.subject === subject)) throw new MockHttpError(422, 'Choose a subject.');
    if (reason.trim().length < 10) throw new MockHttpError(422, 'Write at least 10 characters about why.');
    if (result.recheckSubjects.includes(subject)) throw new MockHttpError(409, `A re-check for ${subject} is already asked.`);
    result.recheckSubjects.push(subject);
    return { ok: true };
  },
  'GET /attendance/month': (_body, params): AttendanceMonth => {
    requireProfile();
    const today = new Date();
    const [year, month] = (params.month ?? isoDay(today).slice(0, 7)).split('-').map(Number);
    const days = monthDays(year, month - 1, today);
    const currentKey = isoDay(today).slice(0, 7);
    return {
      month: `${year}-${String(month).padStart(2, '0')}`,
      label: `${MONTHS[month - 1]} ${year}`,
      days,
      summary: summarise(days.map((d) => d.status)),
      yearPercent: yearAttendance().percent,
      canGoNext: `${year}-${String(month).padStart(2, '0')}` < currentKey,
    };
  },
  'GET /calendar': () => {
    requireProfile();
    return EVENTS;
  },
  'GET /pickup': (_body, params): PickupRequest => {
    requireProfile('parent');
    if (params.id !== db.pickup.id) throw new MockHttpError(404, 'This pickup request has expired.');
    return db.pickup;
  },
  'POST /pickup/decide': (body): PickupRequest => {
    requireProfile('parent');
    const { id, decision } = body as DecidePickupBody;
    if (id !== db.pickup.id) throw new MockHttpError(404, 'This pickup request has expired.');
    if (db.pickup.status !== 'pending') throw new MockHttpError(409, 'You have already answered this request.');
    db.pickup.status = decision === 'approve' ? 'approved' : 'declined';
    db.pickup.releaseCode = decision === 'approve' ? '7319' : null;
    db.notifications.forEach((n) => {
      if (n.kind === 'pickup') n.read = true;
    });
    return db.pickup;
  },
  'GET /notifications': () => {
    requireProfile();
    return [...db.notifications].sort((a, b) => b.at.localeCompare(a.at));
  },
  'POST /notifications/read': (body) => {
    requireProfile();
    const item = db.notifications.find((n) => n.id === (body as { id: string }).id);
    if (item) item.read = true;
    return { ok: true };
  },
  'POST /notifications/read-all': () => {
    requireProfile();
    db.notifications.forEach((n) => {
      n.read = true;
    });
    return { ok: true };
  },
  'GET /child': () => {
    requireProfile();
    return CHILD_PROFILE;
  },
};
