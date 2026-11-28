import { useEffect, useMemo, useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useGetClassAttendanceQuery, useSubmitClassAttendanceMutation } from '@/redux/api/attendance/attendanceApi';
import type { AttendanceMark } from '@/redux/api/attendance/types';
import type { MarkOption } from '@/components/MarkToggle/types';
import { formatTime, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { CountTile, StudentRow } from './types';

export const MARK_OPTIONS: MarkOption<AttendanceMark>[] = [
  { key: 'P', label: 'P', tone: 'success', accessibilityLabel: 'Present' },
  { key: 'A', label: 'A', tone: 'danger', accessibilityLabel: 'Absent' },
  { key: 'L', label: 'L', tone: 'warning', accessibilityLabel: 'Late' },
];

export const useAttendanceScreen = () => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetClassAttendanceQuery();
  const [submit, { isLoading: isSubmitting }] = useSubmitClassAttendanceMutation();
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');

  // Start from what the server has (the draft, or what was submitted).
  useEffect(() => {
    if (data) setMarks(Object.fromEntries(data.students.map((student) => [student.id, student.mark])));
  }, [data]);

  const students = useMemo(() => data?.students ?? [], [data]);
  const count = (mark: AttendanceMark) => students.filter((student) => marks[student.id] === mark).length;
  const changed = students.some((student) => marks[student.id] !== student.mark);
  const query = search.trim().toLowerCase();

  const rows: StudentRow[] = useMemo(
    () =>
      students
        .filter((student) => !query || student.name.toLowerCase().includes(query) || String(student.roll) === query)
        .map((student) => ({
          id: student.id,
          roll: String(student.roll).padStart(2, '0'),
          name: student.name,
          mark: marks[student.id] ?? null,
        })),
    [students, marks, query],
  );

  const counts: CountTile[] = [
    { key: 'P', label: 'Present', value: count('P'), tone: 'success' },
    { key: 'A', label: 'Absent', value: count('A'), tone: 'danger' },
    { key: 'L', label: 'Late', value: count('L'), tone: 'warning' },
  ];

  const submitted = Boolean(data?.submittedAt);
  const late = count('L');

  const onSubmit = async () => {
    try {
      await submit({ marks }).unwrap();
      toast(`Attendance saved: ${count('P') + late} present, ${count('A')} absent. Parents of absent students are told.`);
    } catch (submitError) {
      toast(getErrorMessage(submitError), 'danger');
    }
  };

  return {
    attendance: data,
    title: data ? `${data.classLabel} · ${data.periodLabel}` : '',
    dateLabel: data ? formatWeekday(data.date) : '',
    statusLine: data?.submittedAt ? `Submitted at ${formatTime(data.submittedAt)}` : data ? `Mark by ${formatTime(data.markBy)}` : '',
    submitted,
    counts,
    rows,
    searchOpen,
    search,
    summary: `${count('P')} present · ${count('A')} absent${late > 0 ? ` · ${late} late` : ''}`,
    submitLabel: submitted ? 'Save changes' : 'Submit attendance',
    canSubmit: !submitted || changed,
    isSubmitting,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onPickClass: () => toast('You are the class teacher of 5-A. Other periods open from your timetable.', 'info'),
    onMarkAllPresent: () => setMarks(Object.fromEntries(students.map((student) => [student.id, 'P' as const]))),
    onToggleSearch: () => {
      setSearchOpen((open) => !open);
      setSearch('');
    },
    onSearch: setSearch,
    onMark: (id: string, mark: AttendanceMark) => setMarks((current) => ({ ...current, [id]: mark })),
    onSubmit,
  };
};
