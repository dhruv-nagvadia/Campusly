import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { GradingPresetDto } from '@/api/dto/exams';
import { useCreateGradingSchemeMutation } from '@/api/endpoints/exams';
import { Alert, Badge, Button, Modal, Select, TextField, useToast } from '@/components/ui';
import { EXAM_TEXTS, GRADING_TYPE_LABELS, GRADING_TYPES, type GradingType } from '@/domain/exams';
import { newRequestId } from '../examsUi';
import styles from '../grading.module.css';
import page from '../exams.module.css';

interface Props {
  yearId: string;
  schoolId: string;
  presets: GradingPresetDto[];
  nameMax: number;
  onClose: () => void;
  /** Start from scratch: the editor opens with an empty table, nothing is saved yet. */
  onScratch: (name: string, type: GradingType) => void;
  onAdded: (id: string) => void;
}

/** a4: "Add a scale": a starter scale (with its note) or a scale made by hand. A starter creates a Draft at once; a second copy of one is asked for. */
export function AddScaleDialog({ yearId, schoolId, presets, nameMax, onClose, onScratch, onAdded }: Props) {
  const toast = useToast();
  const [create, { isLoading }] = useCreateGradingSchemeMutation();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<GradingType>('five_point');
  const [nameError, setNameError] = useState<string | null>(null);

  const add = async (p: GradingPresetDto) => {
    if (p.added && again !== p.key) return setAgain(p.key);
    setError(null);
    setBusyKey(p.key);
    try {
      const res = await create({
        schoolId,
        body: {
          yearId,
          presetKey: p.key,
          name: p.added ? `${p.name} (copy)` : p.name,
          type: p.type,
          passMark: p.passMark,
          bands: p.bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description })),
          groupIds: [],
          clientRequestId: newRequestId(),
        },
      }).unwrap();
      toast('Scale saved.');
      onAdded(res.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  };

  const scratch = () => {
    const n = name.trim();
    if (n.length === 0) return setNameError('Enter the scale name.');
    if (n.length > nameMax) return setNameError(`Use ${nameMax} characters or fewer.`);
    onScratch(n, type);
  };

  return (
    <Modal open onClose={onClose} size="md" locked={isLoading} title="Add a scale" description={EXAM_TEXTS.starterNote} footer={<div className={page.footerButtons}><Button variant="secondary" onClick={onClose} disabled={isLoading}>Cancel</Button></div>}>
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className={styles.presetList} aria-label="Starter scales">
          {presets.map((p) => (
            <li key={p.key} className={styles.preset}>
              <span className={page.tags}>
                <strong>{p.name}</strong>
                <Badge tone="neutral">{GRADING_TYPE_LABELS[p.type]}</Badge>
                {p.added && <Badge tone="info">Added</Badge>}
              </span>
              <span className={page.small}>{p.note}</span>
              {p.bands.length > 0 && <span className={page.small}>{p.bands.map((b) => b.label).join(', ')}</span>}
              {again === p.key && <Alert tone="warning">This year already has a scale made from this starter. Add another copy?</Alert>}
              <div>
                <Button size="sm" variant="secondary" loading={busyKey === p.key} disabled={isLoading} aria-label={`Add ${p.name}`} onClick={() => void add(p)}>
                  {again === p.key ? 'Add another copy' : 'Add'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <div className={styles.preset}>
          <strong>Start from scratch</strong>
          <TextField label="Name" value={name} maxLength={nameMax} autoComplete="off" onChange={(e) => { setName(e.target.value); setNameError(null); }} error={nameError ?? undefined} />
          <Select label="Type" value={type} onChange={(e) => setType(e.target.value as GradingType)} options={GRADING_TYPES.map((t) => ({ value: t, label: GRADING_TYPE_LABELS[t] }))} helper="You fill in the bands next. Nothing is saved until you press Save." />
          <div>
            <Button size="sm" onClick={scratch} disabled={isLoading}>
              Start from scratch
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
