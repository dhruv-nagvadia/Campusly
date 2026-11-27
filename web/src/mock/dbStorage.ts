import { reportSave } from '@/lib/storageHealth';
import { lzPack, lzUnpack } from './storeCodec';

/**
 * How the simulated database is kept in localStorage. One key, one atomic setItem, but every table is
 * packed on its own (lzPack) and the packed text is cached by the table's JSON, so a save only packs the
 * tables that changed. The key holds: "CDB2 <version>" then, per table, a line with its name and a line
 * with its packed text (packed text never contains a line break).
 *
 * The old format (v1) was the plain JSON of the whole database; it is read once and then removed.
 */
const KEY = 'campusly.mockdb.v2';
const LEGACY_KEY = 'campusly.mockdb.v1';
const MAGIC = 'CDB2';

const packedByTable = new Map<string, { json: string; packed: string }>();

export function readStoredDb<T extends { version: number }>(storage: Storage | null, version: number): T | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(KEY);
    if (raw) {
      const lines = raw.split('\n');
      if (lines[0] === `${MAGIC} ${version}`) {
        const parts: string[] = [];
        for (let i = 1; i + 1 < lines.length; i += 2) {
          const name = lines[i] as string;
          const packed = lines[i + 1] as string;
          const json = lzUnpack(packed);
          packedByTable.set(name, { json, packed });
          parts.push(`${JSON.stringify(name)}:${json}`);
        }
        const db = JSON.parse(`{${parts.join(',')}}`) as T;
        if (db.version === version) return db;
      }
    }
    const legacy = storage.getItem(LEGACY_KEY);
    if (legacy) {
      const db = JSON.parse(legacy) as T;
      if (db.version === version) return db;
    }
  } catch {
    /* unreadable or half-written: start from a fresh seed */
  }
  packedByTable.clear();
  return null;
}

/** Saves the whole database; returns false (and tells the shell) when the browser refuses it. */
export function writeStoredDb(storage: Storage | null, db: { version: number }): boolean {
  if (!storage) return false;
  try {
    const lines = [`${MAGIC} ${db.version}`];
    const seen = new Set<string>();
    for (const [name, value] of Object.entries(db)) {
      if (value === undefined) continue;
      const json = JSON.stringify(value);
      let hit = packedByTable.get(name);
      if (hit?.json !== json) {
        hit = { json, packed: lzPack(json) };
        packedByTable.set(name, hit);
      }
      seen.add(name);
      lines.push(name, hit.packed);
    }
    for (const name of [...packedByTable.keys()]) if (!seen.has(name)) packedByTable.delete(name);
    const text = lines.join('\n');
    try {
      storage.setItem(KEY, text);
    } catch (e) {
      // The old plain copy may still be holding most of the quota: drop it and try once more.
      if (storage.getItem(LEGACY_KEY) === null) throw e;
      storage.removeItem(LEGACY_KEY);
      storage.setItem(KEY, text);
    }
    storage.removeItem(LEGACY_KEY);
    reportSave(true);
    return true;
  } catch {
    reportSave(false);
    return false;
  }
}
