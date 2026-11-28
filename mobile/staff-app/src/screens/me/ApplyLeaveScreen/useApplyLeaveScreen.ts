import { useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useApplyLeaveMutation, useGetLeavesQuery } from '@/redux/api/me/meApi';
import type { LeaveType } from '@/redux/api/me/types';
import { formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import { validateLeave } from './validation';

const pad = (n: number) => String(n).padStart(2, '0');
/** The next 14 days without Sundays. */
const DAYS = Array.from({ length: 16 }, (_, i) => {
  const d = new Date();
  d.setDate(d.getDate() + i + 1);
  return d;
})
  .filter((d) => d.getDay() !== 0)
  .slice(0, 14)
  .map((d) => {
    const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00`;
    return { key: iso, label: formatWeekday(iso) };
  });

export const useApplyLeaveScreen = () => {
  const toast = useToast();
  const { navigation } = useAppNavigation();
  const { data } = useGetLeavesQuery();
  const [apply, { isLoading }] = useApplyLeaveMutation();
  const [type, setType] = useState<LeaveType>('casual');
  const [from, setFrom] = useState(DAYS[0].key);
  const [to, setTo] = useState(DAYS[0].key);
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const errors = validateLeave(from, to, reason);

  const onSubmit = async () => {
    setTouched(true);
    if (errors.dates || errors.reason) return;
    try {
      await apply({ type, from, to: halfDay ? from : to, halfDay, reason }).unwrap();
      toast('Leave request sent to the Principal');
      navigation.goBack();
    } catch (applyError) {
      toast(getErrorMessage(applyError), 'danger');
    }
  };

  return {
    types: (data?.balance ?? []).map((b) => ({ key: b.type, label: b.label, count: b.left })),
    type,
    fromDays: DAYS,
    toDays: DAYS.filter((d) => d.key >= from),
    from,
    to,
    halfDay,
    reason,
    datesError: touched ? errors.dates : null,
    reasonError: touched ? errors.reason : null,
    isSaving: isLoading,
    onType: setType,
    onFrom: (key: string) => {
      setFrom(key);
      if (to < key) setTo(key);
    },
    onTo: setTo,
    onToggleHalf: () => setHalfDay((v) => !v),
    onReason: setReason,
    onSubmit,
  };
};
