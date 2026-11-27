import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useCopyStructuresMutation } from '@/api/endpoints/fees';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { COPY_PERCENT_DEFAULT } from '@/domain/fees';
import { copySchema, PERCENT_ERROR } from '@/lib/validationFees';
import { serverFields } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  from: { yearId: string; yearName: string };
  toYearId: string;
  onClose: () => void;
}

/** Screen 13: draft structures for a new year from last year's, with a percentage increase. */
export function CopyYearModal({ schoolId, from, toYearId, onClose }: Props) {
  const toast = useToast();
  const [copy, { isLoading }] = useCopyStructuresMutation();
  const [percent, setPercent] = useState(String(COPY_PERCENT_DEFAULT));
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[] | null>(null);
  const pct = percent.trim() === '' ? Number.NaN : Number(percent);
  const label = `Copy ${from.yearName} + ${Number.isFinite(pct) ? pct : '?'}%`;

  const submit = async () => {
    setFormError(null);
    const parsed = copySchema.safeParse({ fromYearId: from.yearId, toYearId, percent: pct });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? PERCENT_ERROR);
      return;
    }
    setError(undefined);
    try {
      const r = await copy({ schoolId, body: parsed.data }).unwrap();
      toast('Drafts created. Check the FRC limit before submitting.');
      if (r.skippedClasses.length > 0) setSkipped(r.skippedClasses);
      else onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.percent) setError(fields.percent);
      else setFormError(errorMessage(e));
    }
  };

  if (skipped) {
    return (
      <Modal open onClose={onClose} title={`Copy ${from.yearName} structures`} footer={<Button onClick={onClose}>Done</Button>}>
        <div className={styles.stack}>
          <Alert tone="success">Drafts created. Check the FRC limit before submitting.</Alert>
          <Alert tone="warning">Skipped classes: {skipped.join(', ')}</Alert>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Copy ${from.yearName} structures`}
      description="One draft is made for each structure of last year, with the same classes, plan and FRC settings."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            {label}
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Increase (percent)" required type="number" inputMode="decimal" min={0} max={50} step="any" value={percent} onChange={(e) => setPercent(e.target.value)} error={error} helper="Compulsory heads go up by this percent and are rounded to Rs 100. One-time heads are copied without change." />
      </div>
    </Modal>
  );
}
