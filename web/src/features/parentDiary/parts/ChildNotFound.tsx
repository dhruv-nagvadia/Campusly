import { FileQuestion } from 'lucide-react';
import { ButtonLink, EmptyState } from '@/components/ui';
import { CHILD_NOT_FOUND, DIARY_PATH } from './paths';

/** A child of another family, or a wrong `studentId` in the address: never the list (HW17). */
export function ChildNotFound() {
  return (
    <EmptyState
      icon={FileQuestion}
      title={CHILD_NOT_FOUND}
      actions={
        <ButtonLink to={DIARY_PATH} replace>
          Open Diary
        </ButtonLink>
      }
    />
  );
}
