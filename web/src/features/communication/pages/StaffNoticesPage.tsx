import { Bell } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useGetNoticesQuery, useReadNoticeMutation } from '@/api/endpoints/communication';
import { useAppSelector } from '@/app/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, EmptyState, PageHeader, useToast } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { NoticeItem } from '../parts/NoticeItem';
import styles from '../parts/Notice.module.css';

/** The roles that also send, so a link to the circulars list is useful to them. */
const SENDERS: readonly RoleKey[] = ['principal', 'vice_principal', 'administrative_officer'];

/** Flow 14a-1, screen a8: the notices sent to staff. Opening an unread notice marks it read. */
export function StaffNoticesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Notices');
  const toast = useToast();
  const workspace = useAppSelector(selectActiveWorkspace);
  const { data, isLoading, error, refetch } = useGetNoticesQuery({ schoolId });
  const [readNotice] = useReadNoticeMutation();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string, unread: boolean) => {
    const opening = !open.has(id);
    setOpen((prev) => {
      const next = new Set(prev);
      if (opening) next.add(id);
      else next.delete(id);
      return next;
    });
    if (opening && unread) {
      readNotice({ schoolId, circularId: id })
        .unwrap()
        .catch((e: unknown) => toast(`We could not mark this notice as read. ${errorMessage(e)}`, 'danger'));
    }
  };

  const items = [...(data?.items ?? [])].sort((a, b) => b.at - a.at);
  const sends = !!workspace && SENDERS.includes(workspace.roleKey);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Notices"
        subtitle="Notices from the Principal and the office."
        actions={
          sends ? (
            <ButtonLink to={`/schools/${schoolId}/circulars`} variant="secondary">
              Open circulars and notices
            </ButtonLink>
          ) : undefined
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data &&
          (items.length === 0 ? (
            <EmptyState icon={Bell} title="No notices yet.">
              Notices from the Principal and the office appear here.
            </EmptyState>
          ) : (
            <>
              <p className={styles.summary} aria-live="polite">
                {data.unread > 0 ? `${data.unread} unread` : 'Everything is read.'}
              </p>
              <ul className={styles.list} aria-label="Notices, newest first">
                {items.map((n) => (
                  <NoticeItem key={n.id} notice={n} open={open.has(n.id)} onToggle={() => toggle(n.id, n.unread)} />
                ))}
              </ul>
            </>
          ))}
      </QueryState>
    </div>
  );
}
