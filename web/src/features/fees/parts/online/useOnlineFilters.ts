import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDaysIso, daysBetween } from '@/domain/academic';
import { REMINDERS_ORDER_ERROR, REMINDERS_RANGE_ERROR } from '@/domain/dues';
import { istDay } from '../today';

const DATE_ERROR = 'Choose a date.';

export const isoDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The message for the dates, or null when the range may be asked for. */
export function rangeProblem(from: string, to: string): string | null {
  if (!isoDate(from) || !isoDate(to)) return DATE_ERROR;
  if (from > to) return REMINDERS_ORDER_ERROR;
  if (daysBetween(from, to) > 365) return REMINDERS_RANGE_ERROR;
  return null;
}

/**
 * The filters of an Online payments list live in the address (so the tab can be shared and the Back button works):
 * `from` and `to` (default the last 30 days), `page`, and whatever the tab adds through `change`.
 * A range that does not pass the checks stays in the fields only and is never sent to the server.
 */
export function useOnlineFilters() {
  const [params, setParams] = useSearchParams();
  const today = istDay();
  const urlFrom = params.get('from');
  const urlTo = params.get('to');
  const to = isoDate(urlTo) ? urlTo : today;
  const from = isoDate(urlFrom) ? urlFrom : addDaysIso(to, -29);
  const page = Math.max(1, Number(params.get('page')) || 1);

  // What was typed while the range is not valid yet.
  const [typed, setTyped] = useState<{ from: string; to: string } | null>(null);
  const fromInput = typed?.from ?? from;
  const toInput = typed?.to ?? to;
  const clientProblem = typed ? rangeProblem(typed.from, typed.to) : null;

  const change = (patch: Record<string, string>, keepPage = false) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        if (!keepPage) n.delete('page');
        return n;
      },
      { replace: true },
    );

  const changeDates = (nextFrom: string, nextTo: string) => {
    if (rangeProblem(nextFrom, nextTo)) {
      setTyped({ from: nextFrom, to: nextTo });
      return;
    }
    setTyped(null);
    change({ from: nextFrom, to: nextTo });
  };

  return { params, setParams, change, from, to, page, fromInput, toInput, clientProblem, changeDates };
}
