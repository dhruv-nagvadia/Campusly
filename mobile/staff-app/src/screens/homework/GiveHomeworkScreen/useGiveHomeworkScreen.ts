import { useEffect, useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetHomeworkOptionsQuery, useGiveHomeworkMutation } from '@/redux/api/homework/homeworkApi';
import { formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { DueOption } from './types';
import { validateHomework } from './validation';

const pad = (n: number) => String(n).padStart(2, '0');
const dayIso = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00`;
};

const DUE: DueOption[] = [1, 2, 3, 7].map((offset) => ({
  key: String(offset),
  label: offset === 1 ? 'Tomorrow' : formatWeekday(dayIso(offset)),
  date: dayIso(offset),
}));

export const useGiveHomeworkScreen = () => {
  const { navigation } = useAppNavigation();
  const toast = useToast();
  const { data: options } = useGetHomeworkOptionsQuery();
  const [give, { isLoading }] = useGiveHomeworkMutation();
  const [classLabel, setClassLabel] = useState<string | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [due, setDue] = useState(DUE[0].key);
  const [hasAttachment, setHasAttachment] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!classLabel && options?.[0]) setClassLabel(options[0].classLabel);
  }, [options, classLabel]);

  const subjects = options?.find((o) => o.classLabel === classLabel)?.subjects ?? [];
  useEffect(() => {
    setSubject(subjects[0] ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classLabel]);

  const errors = validateHomework(title);

  const onSubmit = async () => {
    setTouched(true);
    if (errors.title || !classLabel || !subject) return;
    try {
      await give({ classLabel, subject, title, details, dueDate: DUE.find((d) => d.key === due)?.date ?? DUE[0].date, hasAttachment }).unwrap();
      toast(`Homework sent to ${classLabel} parents and students`);
      navigation.goBack();
    } catch (giveError) {
      toast(getErrorMessage(giveError), 'danger');
    }
  };

  return {
    classes: (options ?? []).map((o) => ({ key: o.classLabel, label: o.classLabel.replace('Class ', '') })),
    subjects: subjects.map((s) => ({ key: s, label: s })),
    dueOptions: DUE.map((d) => ({ key: d.key, label: d.label })),
    classLabel: classLabel ?? '',
    subject: subject ?? '',
    title,
    details,
    due,
    hasAttachment,
    titleError: touched ? errors.title : null,
    isSaving: isLoading,
    onClass: setClassLabel,
    onSubject: setSubject,
    onTitle: setTitle,
    onDetails: setDetails,
    onDue: setDue,
    onToggleAttachment: () => setHasAttachment((v) => !v),
    onSubmit,
  };
};
