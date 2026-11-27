import { useSyncExternalStore } from 'react';

/**
 * Whether the demo database could be saved to the browser. The simulated backend reports every save;
 * the shell shows a notice while the last save failed (browser storage full or blocked).
 */
let failed = false;
const listeners = new Set<() => void>();

export function reportSave(ok: boolean): void {
  if (failed === !ok) return;
  failed = !ok;
  if (failed) console.warn('Campusly demo: the database could not be saved (browser storage is full). Changes will be lost on reload.');
  listeners.forEach((l) => l());
}

export const isSaveFailing = (): boolean => failed;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSaveFailing(): boolean {
  return useSyncExternalStore(subscribe, isSaveFailing, () => false);
}
