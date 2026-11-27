import { Sparkles } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { findPlanned } from '@/app/navigation';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import { NotFoundPage } from '@/features/auth/pages/NotFoundPage';
import styles from './home.module.css';

/** Menu item whose screen comes in a later release: a friendly "Coming soon" (schools see it, so no flow numbers). */
export function PlannedPage() {
  const { slug = '' } = useParams();
  const workspace = useAppSelector(selectActiveWorkspace);
  const item = findPlanned(slug, workspace);
  useDocumentTitle(item?.label ?? 'Planned');

  if (!item) return <NotFoundPage home="/home" />;

  return (
    <>
      <PageHeader title={item.label} />
      <div className={styles.state}>
        <EmptyState icon={Sparkles} title="Coming soon" actions={<ButtonLink variant="secondary" to="/home">Go to home</ButtonLink>}>
          {item.label} is on its way and comes in an upcoming release of Campusly.
        </EmptyState>
      </div>
    </>
  );
}
