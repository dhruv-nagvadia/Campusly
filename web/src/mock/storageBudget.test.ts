import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSaveFailing, reportSave } from '@/lib/storageHealth';
import { getDb, saveDb, useFreshMockDb } from './db';
import { lzPack, lzUnpack } from './storeCodec';

const KEY = 'campusly.mockdb.v2';
const SEED_TIMEOUT = 120_000;

afterEach(() => {
  vi.restoreAllMocks();
  reportSave(true);
  localStorage.clear();
});

describe('lzPack / lzUnpack', () => {
  const rnd = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(32 + ((i * 7919 + (i >> 3) * 104729) % 95))).join('');
  const samples: Record<string, string> = {
    empty: '',
    one: 'x',
    short: '[]',
    ascii: JSON.stringify({ id: 'stu_1', name: 'Vivaan', rows: Array.from({ length: 300 }, (_, i) => ({ i, ok: i % 3 === 0 })) }),
    unicode: JSON.stringify({ gu: 'અમદાવાદ ગુજરાત', hi: 'नमस्ते', emoji: '😀👍🏽', rupee: '₹1,200', cjk: '日本語', high: '￿\ud83d' }),
    longRun: 'a'.repeat(200_000),
    noise: rnd(50_000),
  };
  for (const [name, text] of Object.entries(samples)) {
    it(`round-trips ${name}`, () => {
      const packed = lzPack(text);
      expect(lzUnpack(packed)).toBe(text);
      for (let i = 0; i < packed.length; i++) {
        const c = packed.charCodeAt(i);
        expect(c >= 32 && c < 0xd800).toBe(true);
      }
    });
  }
  it('makes repetitive JSON at least 4 times smaller', () => {
    const text = (samples.ascii ?? '').repeat(20);
    expect(lzPack(text).length).toBeLessThan(text.length / 4);
  });
});

describe('saving the database', () => {
  it('saves packed and reads back the same database', async () => {
    const original = useFreshMockDb();
    saveDb();
    expect(localStorage.getItem(KEY)?.startsWith('CDB2 ')).toBe(true);
    vi.resetModules();
    const reloaded = await import('./db');
    expect(reloaded.getDb()).toEqual(original);
  }, SEED_TIMEOUT);

  it('reads a database saved in the old plain format and drops it on the next save', async () => {
    const original = useFreshMockDb();
    // the plain seed is now larger than the 5 M storage quota of the test browser (that is why the database is saved packed), so the old plain copy is written without the biggest tables
    for (const table of ['studentDocuments', 'studentConsents', 'attendanceRegisters', 'staffPunches', 'attendancePeriodRegisters'] as const) {
      (original as unknown as Record<string, unknown[]>)[table] = [];
    }
    localStorage.setItem('campusly.mockdb.v1', JSON.stringify(original));
    vi.resetModules();
    const reloaded = await import('./db');
    expect(reloaded.getDb()).toEqual(original);
    reloaded.saveDb();
    expect(localStorage.getItem('campusly.mockdb.v1')).toBeNull();
    expect(localStorage.getItem(KEY)).not.toBeNull();
  }, SEED_TIMEOUT);

  it('flags a save the browser refuses, logs it once, and clears the flag when saving works again', () => {
    useFreshMockDb();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    saveDb();
    saveDb();
    expect(isSaveFailing()).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(getDb().version).toBeGreaterThan(0); // the in-memory database still works
    set.mockRestore();
    saveDb();
    expect(isSaveFailing()).toBe(false);
  }, SEED_TIMEOUT);
});

/**
 * Budget guard: browsers keep about 5 million characters of localStorage per origin (5,242,880 in Chrome).
 * If this fails, a new flow made the seed too big: generate less, or drop a derived field. Do not raise the limits.
 */
describe('storage budget', () => {
  it('keeps the fresh seed within the budget', () => {
    const db = useFreshMockDb();
    const raw = JSON.stringify(db).length;
    saveDb();
    const stored = localStorage.getItem(KEY)?.length ?? Infinity;
    expect(stored, `stored seed is ${stored} characters`).toBeLessThanOrEqual(1_200_000);
    expect(raw, `plain seed is ${raw} characters`).toBeLessThanOrEqual(6_000_000);
  }, SEED_TIMEOUT);
});
