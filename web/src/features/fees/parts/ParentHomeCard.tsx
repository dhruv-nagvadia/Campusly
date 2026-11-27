import { CheckCircle2 } from 'lucide-react';
import { useGetParentFeesQuery } from '@/api/endpoints/online';
import { useAppSelector } from '@/app/hooks';
import { ButtonLink, Card } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { rupeeText } from '@/domain/fees';
import { FEES_PATH } from './parent/paths';
import styles from './parent/parent.module.css';

/** Flow 12c: the fees card on a Parent's Home. Nothing is shown while it loads or when it cannot be read; Fees itself explains problems. */
export function ParentHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isParent = workspace?.kind === 'parent';
  const { data } = useGetParentFeesQuery(undefined, { skip: !isParent });
  if (!isParent || !data) return null;

  const owing = data.children.filter((c) => c.dueNow > 0);
  const total = owing.reduce((sum, c) => sum + c.dueNow, 0);
  return (
    <Card
      title="Fees"
      actions={
        <ButtonLink to={FEES_PATH} size="sm">
          {total > 0 ? 'Pay fees' : 'View fees'}
        </ButtonLink>
      }
    >
      {total > 0 ? (
        <p className={styles.summaryMain}>{`Fees due now ${rupeeText(total)} for ${owing.length} ${owing.length === 1 ? 'child' : 'children'}`}</p>
      ) : (
        <p className={styles.noDues}>
          <CheckCircle2 size={20} aria-hidden="true" />
          No fees due.
        </p>
      )}
    </Card>
  );
}
