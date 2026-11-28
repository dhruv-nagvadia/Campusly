import { useEffect } from 'react';

import { useToast } from '@/hooks/useToast';
import { useGetNoticesQuery, useMarkNoticeReadMutation } from '@/redux/api/notices/noticesApi';
import { formatDate, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { noticeStyle } from '@/utils/noticeStyle';

import type { NoticeDetailScreenProps } from './types';

export const useNoticeDetailScreen = ({ route }: NoticeDetailScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetNoticesQuery();
  const [markRead] = useMarkNoticeReadMutation();
  const notice = data?.find((n) => n.id === route.params.id);

  useEffect(() => {
    if (notice && !notice.read) markRead({ id: notice.id });
  }, [notice, markRead]);

  return {
    notice,
    style: notice ? noticeStyle(notice.category) : null,
    when: notice ? `${formatDate(notice.postedAt)}, ${formatTime(notice.postedAt)}` : '',
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : !isLoading && !notice ? 'This notice was withdrawn.' : null,
    onRetry: refetch,
    onOpenAttachment: () => toast(`${notice?.attachment?.name ?? 'File'} saved to Downloads`, 'info'),
    onAcknowledge: () => toast('Thanks. The office can see you have read this.'),
  };
};
