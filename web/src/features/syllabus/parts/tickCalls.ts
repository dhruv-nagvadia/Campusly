import { useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useTickProgressMutation } from '@/api/endpoints/syllabusProgress';
import { useAppDispatch } from '@/app/hooks';
import { useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { STALE_CODES } from './progressUi';

export interface TickScope {
  schoolId: string;
  divisionId: string;
  subjectId: string;
}

/** The date and the substitute note the next tick is saved with. */
export interface TickChoice {
  date: string;
  bySub: boolean;
}

/** Makes the page read again: used when an error shows that the screen holds old data (a chapter dropped meanwhile). */
export function useStaleRefresh(): () => void {
  const dispatch = useAppDispatch();
  return () => {
    dispatch(baseApi.util.invalidateTags(['SyllabusProgress', 'SyllabusPlans']));
  };
}

/** The state and calls of ticking on one division-subject. Used by the C7 card and the C9 page. */
export function useTickCalls(scope: TickScope) {
  const toast = useToast();
  const refresh = useStaleRefresh();
  const [save] = useTickProgressMutation();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | undefined>();

  /** Done on a chapter (no topic) or one topic. Resolves true when saved. */
  const tick = async (chapterId: string, topicId: string | null, choice: TickChoice, today: string): Promise<boolean> => {
    setError(null);
    setDateError(undefined);
    setBusyKey(`${chapterId}:${topicId ?? ''}`);
    try {
      const r = await save({
        ...scope,
        body: {
          chapterId,
          ...(topicId ? { topicId } : {}),
          ...(choice.date && choice.date !== today ? { completedOn: choice.date } : {}),
          ...(choice.bySub ? { bySubstitute: true } : {}),
          clientRequestId: id('tck'),
          clientTickedAt: Date.now(),
        },
      }).unwrap();
      toast(r.message);
      return true;
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.completedOn) setDateError(fields.completedOn);
      else setError(errorMessage(e));
      const code = errorCode(e);
      if (code && STALE_CODES.includes(code)) refresh();
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  return { tick, busyKey, busy: busyKey !== null, error, dateError, clearError: () => { setError(null); setDateError(undefined); } };
}
