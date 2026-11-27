import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OnboardingData } from '@/api/dto/onboarding';
import { errorMessage } from '@/api/dto/common';
import { useSaveDraftMutation } from '@/api/endpoints/onboarding';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { useToast } from '@/components/ui';
import { dataChanged } from './onboardingSlice';

/** The three wizard pages in order. Index 0 is "Trust basics". The plan is chosen later, per school. */
export const STEP_PATHS = ['/start/trust', '/start/owner', '/start/review'] as const;

/** Drop values the server's draft schema cannot take (empty numbers). Strings are kept as typed. */
function forDraft(values: Partial<OnboardingData>): Partial<OnboardingData> {
  const out: Partial<OnboardingData> = {};
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/**
 * What every wizard page needs: the data typed so far, a way to save it as a draft, and a way to
 * move to the next page. `index` is the zero-based page (0 = Trust basics).
 */
export function useWizard(index: number) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const data = useAppSelector((s) => s.onboarding.data);
  const [save, { isLoading: saving }] = useSaveDraftMutation();

  /** Keep `values` in the store and in the saved draft, continuing at `step` (1 to 3). Throws on failure. */
  const persist = useCallback(
    async (values: Partial<OnboardingData>, step: number) => {
      dispatch(dataChanged(values));
      await save({ step, data: forDraft({ ...data, ...values }) }).unwrap();
    },
    [dispatch, save, data],
  );

  /** "Save draft" button: stay on the page. */
  const saveDraft = useCallback(
    async (values: Partial<OnboardingData>) => {
      try {
        await persist(values, index + 1);
        toast('Draft saved. You can finish later.');
      } catch (e) {
        toast(errorMessage(e), 'danger');
      }
    },
    [persist, index, toast],
  );

  /** "Next": save the draft at the next step, then open the next page. Throws when saving fails. */
  const next = useCallback(
    async (values: Partial<OnboardingData>) => {
      await persist(values, index + 2);
      const to = STEP_PATHS[index + 1];
      if (to) navigate(to);
    },
    [persist, index, navigate],
  );

  return { data, saving, saveDraft, next, back: STEP_PATHS[index - 1] ?? '/start' };
}
