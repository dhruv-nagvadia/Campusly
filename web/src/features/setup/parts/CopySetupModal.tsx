import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { CopyItemDto, CopyResultDto } from '@/api/dto/setup';
import { useCopySetupMutation, useGetCopyOptionsQuery } from '@/api/endpoints/setup';
import { Alert, Badge, Button, Checkbox, Modal, Select, Skeleton, useToast } from '@/components/ui';
import { COPY_NEVER, type CopyItemKey } from '@/domain/setup';
import styles from '../setup.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  schoolId: string;
  schoolName: string;
}

/** Flow 8, screen 3: copy chosen setup items from another school of the Trust. Trustees with edit access only. */
export function CopySetupModal({ open, onClose, schoolId, schoolName }: Props) {
  const [result, setResult] = useState<CopyResultDto | null>(null);
  const close = () => {
    setResult(null);
    onClose();
  };
  return (
    <Modal open={open} onClose={close} size="md" title="Copy setup from an existing school" description={`Into ${schoolName}. ${COPY_NEVER}`}>
      {result ? <Done result={result} onClose={close} /> : <Choose schoolId={schoolId} onClose={close} onDone={setResult} />}
    </Modal>
  );
}

function Choose({ schoolId, onClose, onDone }: { schoolId: string; onClose: () => void; onDone: (r: CopyResultDto) => void }) {
  const { data, isLoading, error, refetch } = useGetCopyOptionsQuery(schoolId);
  const [copy, { isLoading: copying }] = useCopySetupMutation();
  const toast = useToast();
  const [sourceId, setSourceId] = useState('');
  const [picked, setPicked] = useState<CopyItemKey[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  if (isLoading) return <Skeleton lines={5} />;
  if (error || !data) {
    return (
      <Alert
        tone="danger"
        action={
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {errorMessage(error)}
      </Alert>
    );
  }
  if (data.sources.length === 0) return <Alert tone="info">This Trust has no other school to copy from yet.</Alert>;

  const source = data.sources.find((s) => s.id === sourceId);
  const toggle = (k: CopyItemKey, on: boolean) => {
    setProblem(null);
    setPicked((p) => (on ? [...p, k] : p.filter((x) => x !== k)));
  };
  const onCopy = async () => {
    if (!source) return setProblem('Choose the school to copy from');
    if (picked.length === 0) return setProblem('Pick at least one item');
    try {
      const r = await copy({ schoolId, body: { sourceSchoolId: source.id, items: picked } }).unwrap();
      toast(`Setup copied from ${r.sourceName}. Review departments, classes and subjects.`);
      onDone(r);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <div className={styles.items}>
      <Select
        label="Copy from"
        placeholder="Choose a school"
        value={sourceId}
        onChange={(e) => {
          setSourceId(e.target.value);
          setPicked([]);
          setProblem(null);
        }}
        options={data.sources.map((s) => ({ value: s.id, label: `${s.name}, ${s.city}` }))}
      />
      {source && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.groupTitle}>What to copy</legend>
          {source.items.map((i) => (
            <Item key={i.key} item={i} checked={picked.includes(i.key)} onChange={(on) => toggle(i.key, on)} />
          ))}
        </fieldset>
      )}
      {problem && <Alert tone="danger">{problem}</Alert>}
      <div className={styles.footerButtons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void onCopy()} loading={copying} disabled={!source}>
          Copy
        </Button>
      </div>
    </div>
  );
}

function Item({ item, checked, onChange }: { item: CopyItemDto; checked: boolean; onChange: (on: boolean) => void }) {
  const helper = item.disabledReason ?? (item.targetHasData ? 'Not copied: already has data' : undefined);
  return (
    <Checkbox
      label={
        <>
          {item.label} <span className={styles.muted}>({item.countText})</span>
        </>
      }
      helper={helper}
      checked={checked}
      disabled={!!item.disabledReason}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

function Done({ result, onClose }: { result: CopyResultDto; onClose: () => void }) {
  return (
    <div className={styles.items}>
      <Alert tone="success">Setup copied from {result.sourceName}. Review departments, classes and subjects.</Alert>
      {result.copied.length > 0 && (
        <section className={styles.group} aria-label="Copied">
          <h3 className={styles.groupTitle}>Copied</h3>
          <ul className={styles.checkList}>
            {result.copied.map((c) => (
              <li key={c.key} className={styles.checkItem}>
                <div className={styles.checkText}>
                  <strong>{c.label}</strong>
                  <span className={styles.muted}>{c.text}</span>
                </div>
                <Badge tone="success">Copied</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result.skipped.length > 0 && (
        <section className={styles.group} aria-label="Skipped">
          <h3 className={styles.groupTitle}>Skipped</h3>
          <ul className={styles.checkList}>
            {result.skipped.map((s, n) => (
              <li key={`${s.key}-${n}`} className={styles.checkItem}>
                <div className={styles.checkText}>
                  <strong>{s.label}</strong>
                  <span className={styles.muted}>{s.reason}</span>
                </div>
                <Badge tone="warning">Skipped</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result.copied.length === 0 && result.skipped.length === 0 && <p className={styles.muted}>Nothing was copied.</p>}
      <div className={styles.footerButtons}>
        <Button onClick={onClose}>Done</Button>
      </div>
    </div>
  );
}
