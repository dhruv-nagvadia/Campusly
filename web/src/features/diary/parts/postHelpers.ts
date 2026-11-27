import type { HomeworkAttachmentDto, HomeworkPairDto, HomeworkSlotDto } from '@/api/dto/diary';
import { dayMonth } from '@/domain/diary';

export const pairKey = (p: Pick<HomeworkPairDto, 'divisionId' | 'subjectId'>): string => `${p.divisionId}|${p.subjectId}`;

/** yyyy-mm-dd plus whole days (calendar arithmetic in UTC, so no time zone shift). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Every date from `from` to `to`, oldest first (empty when `from` is after `to`). */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 14; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "20 Oct 2026 (today)" / "19 Oct 2026 (yesterday)" for the taught-on choice. */
export function taughtLabel(date: string, today: string): string {
  const full = `${dayMonth(date)} ${date.slice(0, 4)}`;
  return date === today ? `${full} (today)` : date === addDays(today, -1) ? `${full} (yesterday)` : full;
}

/** The periods that exist for every ticked pair (a period code shared by all of them), oldest first. */
export function commonSlots(slots: readonly HomeworkSlotDto[], pairs: readonly Pick<HomeworkPairDto, 'divisionId' | 'subjectId'>[]): HomeworkSlotDto[] {
  if (pairs.length === 0) return [];
  const keys = new Set(pairs.map(pairKey));
  const byCode = new Map<string, HomeworkSlotDto[]>();
  for (const s of slots) {
    if (!keys.has(pairKey(s))) continue;
    byCode.set(s.slot, [...(byCode.get(s.slot) ?? []), s]);
  }
  const out: HomeworkSlotDto[] = [];
  for (const list of byCode.values()) {
    const first = list[0];
    if (first && new Set(list.map(pairKey)).size === keys.size) out.push(first);
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Photo, PDF or link by the file name; a voice note is made by its own button. */
export const kindOfFile = (name: string): 'photo' | 'pdf' => (/\.pdf$/i.test(name) ? 'pdf' : 'photo');

export const sameFiles = (a: readonly HomeworkAttachmentDto[], b: readonly HomeworkAttachmentDto[]): boolean => JSON.stringify(a) === JSON.stringify(b);
