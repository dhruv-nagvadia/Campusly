import { useSyncExternalStore } from 'react';
import type { PhoneLocation } from '@/domain/staffAttendance';
import type { OfflinePunchItem, PhoneReadingDto } from '@/api/dto/staffAttendance';

/**
 * The phone of the person, simulated (Flow 13d). A real phone gives a GPS fix, a network state and a clock; the Dev panel stands in for them.
 * The values live in this browser only (localStorage), never in the mock database, because they belong to the phone and not to the school.
 * Presses made while the network is off wait in the queue and go to the server when the network is back (R38).
 */

export interface PhoneState {
  location: PhoneLocation;
  online: boolean;
  /** The phone clock minus the real time, in minutes. */
  skewMin: number;
  queue: OfflinePunchItem[];
}

const KEY = 'campusly.phone.v1';
const DEFAULT: PhoneState = { location: 'inside', online: true, skewMin: 0, queue: [] };

function load(): PhoneState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    const v = JSON.parse(raw) as Partial<PhoneState>;
    return {
      location: v.location === 'outside' || v.location === 'off' || v.location === 'fake' ? v.location : 'inside',
      online: v.online !== false,
      skewMin: typeof v.skewMin === 'number' ? v.skewMin : 0,
      queue: Array.isArray(v.queue) ? v.queue : [],
    };
  } catch {
    return DEFAULT;
  }
}

let state: PhoneState = load();
const listeners = new Set<() => void>();

function commit(next: PhoneState): void {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // the phone still works for this tab without storage
  }
  for (const l of listeners) l();
}

export const getPhone = (): PhoneState => state;
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const usePhone = (): PhoneState => useSyncExternalStore(subscribe, getPhone, getPhone);

export const setPhoneLocation = (location: PhoneLocation): void => commit({ ...state, location });
export const setPhoneOnline = (online: boolean): void => commit({ ...state, online });
export const setPhoneSkew = (skewMin: number): void => commit({ ...state, skewMin });
export const resetPhone = (): void => commit(DEFAULT);

/** What the phone reports about where it is right now. */
export const phoneReading = (): PhoneReadingDto => ({ location: state.location });

/** The phone clock in ms. */
export const phoneNow = (): number => Date.now() + state.skewMin * 60_000;

export function queuePunch(direction: 'in' | 'out'): OfflinePunchItem {
  const item: OfflinePunchItem = { at: phoneNow(), skewMin: state.skewMin, direction, phone: phoneReading() };
  commit({ ...state, queue: [...state.queue, item] });
  return item;
}
export const clearQueue = (): void => commit({ ...state, queue: [] });
