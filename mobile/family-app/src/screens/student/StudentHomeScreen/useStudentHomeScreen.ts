import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetResultsQuery } from '@/redux/api/results/resultsApi';
import { useGetStudentHomeQuery } from '@/redux/api/student/studentApi';
import { categoryStyle } from '@/utils/categoryStyle';
import { formatCountdown, formatDayTime, formatRelativeDay } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { useAppSelector } from '@/redux/hooks';
import { greetingIn } from '@/utils/i18n';

import type { NoticeRow, StudentStat } from './types';

export const useStudentHomeScreen = () => {
  const { navigation, openTab } = useAppNavigation();
  const language = useAppSelector((state) => state.ui.language);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetStudentHomeQuery();
  const results = useGetResultsQuery();
  const latest = results.data?.[0];

  const stats: StudentStat[] = data
    ? [
        { id: 'hw', label: 'Homework due', value: String(data.homeworkDue), icon: 'create-outline', tone: 'info', onPress: () => openTab('Homework') },
        { id: 'att', label: 'Attendance', value: `${data.attendancePercent}%`, icon: 'calendar-outline', tone: 'success', onPress: () => navigation.navigate('Attendance') },
        { id: 'res', label: 'Last result', value: latest ? `${latest.percent}%` : '—', icon: 'ribbon-outline', tone: 'warning', onPress: () => openTab('Exams') },
      ]
    : [];

  const notices: NoticeRow[] = (data?.notices ?? []).map((notice) => ({
    id: notice.id,
    title: notice.title,
    when: formatRelativeDay(notice.sentAt),
    ...categoryStyle(notice.category),
  }));

  return {
    home: data,
    greeting: greetingIn(language),
    nextExamWhen: data?.nextExam ? formatDayTime(data.nextExam.startsAt) : '',
    nextExamCountdown: data?.nextExam ? formatCountdown(data.nextExam.startsAt) : '',
    stats,
    notices,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onOpenExams: () => openTab('Exams'),
    onOpenNotices: () => openTab('Notices'),
    onOpenNotice: (id: string) => navigation.navigate('CircularDetail', { id }),
    onOpenProfile: () => openTab('More'),
  };
};
