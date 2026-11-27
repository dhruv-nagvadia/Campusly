import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ImportDraftDto } from '@/api/dto/studentImport';
import { useGetImportDraftQuery, useSaveImportMappingMutation } from '@/api/endpoints/studentImport';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Select } from '@/components/ui';
import { IMPORT_FIELDS } from '@/domain/students';
import { DiscardModal } from './DiscardModal';
import styles from '../studentImport.module.css';

interface MappingStepProps {
  schoolId: string;
  jobId: string;
  onNext: () => void;
  onGone: () => void;
}

const label = (key: string): string => IMPORT_FIELDS.find((f) => f.key === key)?.label ?? key;

/** Step 2: which column of the file is which field. The server guessed from the headings; the person can change any of them. */
export function MappingStep({ schoolId, jobId, onNext, onGone }: MappingStepProps) {
  const query = useGetImportDraftQuery({ schoolId, jobId });
  return (
    <QueryState loading={query.isLoading} error={query.error} retry={() => void query.refetch()} lines={8}>
      {query.data && <Mapping key={query.data.id} draft={query.data} schoolId={schoolId} onNext={onNext} onGone={onGone} />}
    </QueryState>
  );
}

function Mapping({ draft, schoolId, onNext, onGone }: { draft: ImportDraftDto; schoolId: string; onNext: () => void; onGone: () => void }) {
  const [save, { isLoading }] = useSaveImportMappingMutation();
  const [discarding, setDiscarding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // For each file column, the field it holds (or null).
  const [columns, setColumns] = useState<(string | null)[]>(() =>
    draft.headers.map((_, i) => IMPORT_FIELDS.find((f) => draft.mapping[f.key] === i)?.key ?? null),
  );

  const used = new Map<string, number>();
  const duplicates = new Set<number>();
  columns.forEach((field, i) => {
    if (!field) return;
    if (used.has(field)) duplicates.add(i);
    else used.set(field, i);
  });
  const missing = IMPORT_FIELDS.filter((f) => f.required && !used.has(f.key));
  const blocked = missing.length > 0 || duplicates.size > 0;

  const sampleOf = (i: number): string =>
    draft.sample
      .map((r) => r[i] ?? '')
      .filter((v) => v !== '')
      .slice(0, 3)
      .join(', ');

  const next = async () => {
    setFormError(null);
    const mapping: Record<string, number | null> = {};
    for (const f of IMPORT_FIELDS) mapping[f.key] = used.get(f.key) ?? null;
    try {
      await save({ schoolId, jobId: draft.id, body: { mapping } }).unwrap();
      onNext();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      {missing.length > 0 && (
        <Alert tone="danger" title="Some required fields have no column yet">
          Choose a column for: {missing.map((f) => f.label).join(', ')}.
        </Alert>
      )}
      <Card title={`Match the columns of ${draft.fileName}`}>
        <div className={styles.stack}>
          <p className={styles.muted}>
            {draft.rowCount.toLocaleString('en-IN')} rows. Fields marked <span className={styles.required}>required</span> must have a column. Columns you do not need can be left as Do not import.
          </p>
          <div>
            {draft.headers.map((h, i) => {
              const field = columns[i] ?? null;
              const meta = IMPORT_FIELDS.find((f) => f.key === field);
              return (
                <div key={i} className={styles.mapRow}>
                  <div className={styles.tight}>
                    <strong>{h || `Column ${i + 1}`}</strong>
                    {sampleOf(i) && <span className={styles.sample}>{sampleOf(i)}</span>}
                    {meta?.sensitive && <Badge tone="warning">Sensitive: needs consent confirmation</Badge>}
                  </div>
                  <Select
                    label={`Field for ${h || `column ${i + 1}`}`}
                    hideLabel
                    value={field ?? ''}
                    onChange={(e) => setColumns((c) => c.map((x, j) => (j === i ? e.target.value || null : x)))}
                    options={[
                      { value: '', label: 'Do not import' },
                      ...IMPORT_FIELDS.map((f) => ({ value: f.key, label: f.required ? `${f.label} (required)` : f.label })),
                    ]}
                    error={duplicates.has(i) ? `${label(field ?? '')} is already chosen for another column` : undefined}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </Card>
      <div className={styles.pageActions}>
        <Button variant="secondary" onClick={() => setDiscarding(true)} disabled={isLoading}>
          Discard draft
        </Button>
        <Button onClick={() => void next()} loading={isLoading} disabled={blocked}>
          Check the rows
        </Button>
      </div>
      {blocked && <p className={styles.small}>{missing.length > 0 ? 'Choose a column for every required field to continue.' : 'Each field can be used for one column only.'}</p>}
      {discarding && <DiscardModal schoolId={schoolId} jobId={draft.id} fileName={draft.fileName} onClose={() => setDiscarding(false)} onDone={onGone} />}
    </div>
  );
}
