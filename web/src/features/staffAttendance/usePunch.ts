import { useCallback, useEffect, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { PunchCardDto } from '@/api/dto/staffAttendance';
import { usePunchMutation, useSendOfflinePunchesMutation } from '@/api/endpoints/staffAttendance';
import { useToast } from '@/components/ui';
import { clearQueue, getPhone, phoneNow, phoneReading, queuePunch, usePhone } from '@/lib/phoneSim';
import { istDay } from '../fees/parts/today';

export type PunchAction = 'in' | 'out';

export const SAVED_ON_PHONE = 'Saved on your phone. It will be sent when the network is back.';

/** Only one screen sends the queue at a time (the card on Home and My attendance are never open together, but a re-render must not send twice). */
let flushing = false;

/**
 * The punch of the signed-in person: Punch in and Punch out for My attendance (D1) and the Home card (D3), so the two never differ.
 * It follows the phone simulation (`phoneSim`): a press with no network waits in the queue and is sent once when the network is back (R38).
 * `card` is the punch card the server sent; its `canPunchIn` and `canPunchOut` already include the blocked reasons.
 */
export function usePunch(schoolId: string, card: PunchCardDto | null | undefined) {
  const toast = useToast();
  const phone = usePhone();
  const [punch] = usePunchMutation();
  const [sendOffline] = useSendOfflinePunchesMutation();
  const [pending, setPending] = useState<PunchAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<PunchAction | null>(null);

  const send = async (action: PunchAction, confirm: boolean): Promise<void> => {
    setError(null);
    setNotice(null);
    setPending(action);
    try {
      const res = await punch({
        schoolId,
        body: { action, phone: phoneReading(), phoneTime: phoneNow(), ...(confirm ? { confirm: true } : {}) },
      }).unwrap();
      setConfirmAction(null);
      toast(res.message, res.needsReview ? 'warning' : 'success');
    } catch (e) {
      if (errorCode(e) === 'CONFIRM_REPUNCH' && !confirm) {
        setConfirmAction(action);
      } else {
        setConfirmAction(null);
        setError(errorMessage(e));
      }
    } finally {
      setPending(null);
    }
  };

  /** A press: with no network the punch is kept on the phone, otherwise it goes to the server. */
  const press = (action: PunchAction): void => {
    if (!getPhone().online) {
      setError(null);
      queuePunch(action);
      setNotice(SAVED_ON_PHONE);
      return;
    }
    void send(action, false);
  };

  /* ---------- the waiting punches go when the network is back ---------- */

  const hasCard = !!card;
  const flush = useCallback(async (): Promise<void> => {
    if (flushing) return;
    const punches = getPhone().queue;
    if (punches.length === 0) return;
    flushing = true;
    setSendError(null);
    try {
      const res = await sendOffline({ schoolId, body: { punches } }).unwrap();
      clearQueue();
      setNotice(null);
      toast(res.message, res.rejected > 0 || res.needsReview > 0 ? 'warning' : 'success');
    } catch (e) {
      setSendError(errorMessage(e));
    } finally {
      flushing = false;
    }
  }, [schoolId, sendOffline, toast]);

  useEffect(() => {
    if (!hasCard || !schoolId || !phone.online || phone.queue.length === 0) return;
    void flush();
  }, [hasCard, schoolId, phone.online, phone.queue.length, flush]);

  /* ---------- what the buttons may do now ---------- */

  const queuedIn = !!card && phone.queue.some((q) => q.direction === 'in' && istDay(q.at) === card.date);
  const canIn = !!card && card.canPunchIn && !queuedIn;
  const canOut = !!card && (card.canPunchOut || (card.canPunchIn && queuedIn));

  return {
    phone,
    pending,
    busy: pending !== null,
    error,
    dismissError: () => setError(null),
    notice,
    sendError,
    retrySend: () => void flush(),
    queued: phone.queue.length,
    queuedIn,
    canIn,
    canOut,
    press,
    confirmAction,
    confirmPunch: () => {
      if (confirmAction) void send(confirmAction, true);
    },
    cancelConfirm: () => setConfirmAction(null),
  };
}
