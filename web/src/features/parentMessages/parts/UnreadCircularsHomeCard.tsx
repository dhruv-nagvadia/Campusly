import { useGetParentCircularsQuery } from '@/api/endpoints/communication';
import { useAppSelector } from '@/app/hooks';
import { ButtonLink, Card } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { awaitingCount, awaitingText } from './formHelpers';
import { CIRCULARS_PATH } from './paths';
import styles from '../messages.module.css';

/** Flow 14a-1: "Unread circulars (n)" on a Parent's Home. Nothing is shown while it loads or when it cannot be read; Messages itself explains problems. */
export function UnreadCircularsHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isParent = workspace?.kind === 'parent';
  const { data } = useGetParentCircularsQuery(undefined, { skip: !isParent });
  if (!isParent || !data) return null;
  const awaiting = awaitingCount(data.items);
  return (
    <Card
      title={`Unread circulars (${data.unread})`}
      actions={
        <ButtonLink to={CIRCULARS_PATH} size="sm">
          {data.unread > 0 ? 'Read circulars' : 'Open Messages'}
        </ButtonLink>
      }
    >
      <p className={styles.muted}>{data.unread > 0 ? `${data.unread} ${data.unread === 1 ? 'circular is' : 'circulars are'} waiting for you to read.` : 'You have read all circulars.'}</p>
      {awaiting > 0 && <p className={styles.muted}>{awaitingText(awaiting)}</p>}
    </Card>
  );
}
