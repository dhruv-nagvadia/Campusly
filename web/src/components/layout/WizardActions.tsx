import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, ButtonLink } from '@/components/ui';
import styles from './WizardActions.module.css';

interface WizardActionsProps {
  backTo?: string;
  onSaveDraft?: () => void;
  saving?: boolean;
  nextLabel?: ReactNode;
  nextLoading?: boolean;
  nextDisabled?: boolean;
}

/** Back, Save draft and Next row at the bottom of every wizard page. Place it inside the form. */
export function WizardActions({ backTo, onSaveDraft, saving, nextLabel = 'Next', nextLoading, nextDisabled }: WizardActionsProps) {
  return (
    <div className={styles.actions}>
      <div>
        {backTo && (
          <ButtonLink variant="ghost" to={backTo} iconLeft={<ArrowLeft size={16} aria-hidden="true" />}>
            Back
          </ButtonLink>
        )}
      </div>
      <div className={styles.actionsEnd}>
        {onSaveDraft && (
          <Button variant="secondary" onClick={onSaveDraft} loading={saving} disabled={nextLoading}>
            Save draft
          </Button>
        )}
        <Button type="submit" loading={nextLoading} disabled={nextDisabled || saving}>
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
