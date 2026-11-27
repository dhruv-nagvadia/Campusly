import { useState } from 'react';
import type { OverrideDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useGetOverrideQuery, useResetOverrideMutation, useSaveOverrideMutation } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Drawer, useToast } from '@/components/ui';
import { PERIODS_ERROR, PERIODS_MAX } from '@/domain/boardPack';
import styles from '../academic.module.css';

interface OverrideDrawerProps {
  schoolId: string;
  divisionId: string;
  onClose: () => void;
}

/** Flow 6, screen 14: A division that runs other periods than its class. Blank means the same as the class. */
export function OverrideDrawer({ schoolId, divisionId, onClose }: OverrideDrawerProps) {
  const { data, isLoading, error, refetch } = useGetOverrideQuery({ schoolId, divisionId });
  return (
    <Drawer open onClose={onClose} title={data ? `Own periods of ${data.division.label}` : 'Own periods'} subtitle={data ? `Periods per week in ${data.year.name}` : undefined}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Body schoolId={schoolId} divisionId={divisionId} data={data} onClose={onClose} />}
      </QueryState>
    </Drawer>
  );
}

function Body({ schoolId, divisionId, data, onClose }: { schoolId: string; divisionId: string; data: OverrideDto; onClose: () => void }) {
  const toast = useToast();
  const [save, saving] = useSaveOverrideMutation();
  const [reset, resetting] = useResetOverrideMutation();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(data.rows.map((r) => [r.subjectId, r.periods === null ? '' : String(r.periods)])));
  const [formError, setFormError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const busy = saving.isLoading || resetting.isLoading;
  const canEdit = data.can.edit;

  const run = async () => {
    setFormError(null);
    const errors: Record<string, string> = {};
    const cells = data.rows.map((r) => {
      const raw = (values[r.subjectId] ?? '').trim();
      if (raw === '') return { subjectId: r.subjectId, periods: null };
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > PERIODS_MAX) errors[r.subjectId] = PERIODS_ERROR;
      return { subjectId: r.subjectId, periods: n };
    });
    setRowErrors(errors);
    if (Object.keys(errors).length > 0) return;
    try {
      await save({ schoolId, divisionId, body: { cells } }).unwrap();
      toast(`${data.division.label} saved`);
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const back = async () => {
    setFormError(null);
    try {
      await reset({ schoolId, divisionId }).unwrap();
      toast(`${data.division.label} follows its class again`);
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      <p className={styles.muted}>Fill in only the subjects where this division differs from its class. Blank means the same periods as the class.</p>
      <ul className={styles.plainList}>
        {data.rows.map((r) => (
          <li key={r.subjectId} className={styles.phoneRow}>
            <span className={styles.docName}>
              <strong>{r.name}</strong>
              <span className={styles.docMeta}>Class: {r.classPeriods ?? 0} per week</span>
              {rowErrors[r.subjectId] && <span className={styles.docMeta}>{rowErrors[r.subjectId]}</span>}
            </span>
            <input
              className={styles.periodInput}
              inputMode="numeric"
              aria-label={`${r.name}, periods per week for ${data.division.label}`}
              value={values[r.subjectId] ?? ''}
              placeholder={String(r.classPeriods ?? '')}
              disabled={!canEdit || busy}
              onChange={(e) => setValues((v) => ({ ...v, [r.subjectId]: e.target.value }))}
            />
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className={styles.footerButtons}>
          {data.overridden && (
            <Button variant="secondary" onClick={() => void back()} loading={resetting.isLoading} disabled={saving.isLoading}>
              Follow the class again
            </Button>
          )}
          <Button onClick={() => void run()} loading={saving.isLoading} disabled={resetting.isLoading}>
            Save
          </Button>
        </div>
      )}
    </div>
  );
}
