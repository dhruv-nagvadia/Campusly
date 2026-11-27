import { useState } from 'react';
import type { ClassesDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useAddClassMutation, useCreateClassesMutation, useSaveDivisionDefaultsMutation } from '@/api/endpoints/academic';
import { Alert, Button, Modal, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { CAPACITY_ERROR, CAPACITY_MAX, CAPACITY_MIN } from '@/domain/academic';
import styles from '../academic.module.css';

const footer = (onClose: () => void, busy: boolean, label: string, onRun: () => void) => (
  <div className={styles.footerButtons}>
    <Button variant="secondary" onClick={onClose} disabled={busy}>
      Cancel
    </Button>
    <Button onClick={onRun} loading={busy}>
      {label}
    </Button>
  </div>
);

/** Flow 6, screen 9: Add one class of the school profile to the year. */
export function AddClassModal({ data, onClose }: { data: ClassesDto; onClose: () => void }) {
  const toast = useToast();
  const [add, { isLoading }] = useAddClassMutation();
  const [choice, setChoice] = useState(data.addable[0] ? `${data.addable[0].key}|${data.addable[0].board}` : '');
  const [error, setError] = useState<string | null>(null);
  const year = data.year;

  const run = async () => {
    const picked = data.addable.find((a) => `${a.key}|${a.board}` === choice);
    if (!picked || !year) return;
    setError(null);
    try {
      await add({ schoolId: data.schoolId, yearId: year.id, body: { key: picked.key, board: picked.board } }).unwrap();
      toast(`${picked.label} added`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Add class"
      description={`The classes the school profile teaches that ${year?.name ?? 'this year'} does not have yet. The class starts with one division and the starter subjects.`}
      footer={footer(onClose, isLoading, 'Add class', () => void run())}
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {data.addable.length === 0 ? (
          <p className={styles.muted}>Every class of the school profile is already here. To teach another class, change the school profile first.</p>
        ) : (
          <Select label="Class" value={choice} onChange={(e) => setChoice(e.target.value)} options={data.addable.map((a) => ({ value: `${a.key}|${a.board}`, label: a.label }))} />
        )}
      </div>
    </Modal>
  );
}

/** Flow 6, screen 9: Fill an empty year with the classes of the school profile, or copy another year. */
export function CreateClassesModal({ data, onClose }: { data: ClassesDto; onClose: () => void }) {
  const toast = useToast();
  const [create, { isLoading }] = useCreateClassesMutation();
  const [source, setSource] = useState<'profile' | 'copy'>(data.copySources.length > 0 ? 'copy' : 'profile');
  const [fromYearId, setFromYearId] = useState(data.copySources[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const year = data.year;

  const run = async () => {
    if (!year) return;
    setError(null);
    try {
      const res = await create({ schoolId: data.schoolId, yearId: year.id, body: { source, ...(source === 'copy' ? { fromYearId } : {}) } }).unwrap();
      toast(`${res.summary.classes} classes with ${res.summary.divisions} divisions created`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal open onClose={onClose} locked={isLoading} title={`Create the classes of ${year?.name ?? 'this year'}`} footer={footer(onClose, isLoading, 'Create classes', () => void run())}>
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <RadioGroup legend="Start from">
          <Radio name="classes-source" label="The school profile" checked={source === 'profile'} onChange={() => setSource('profile')} helper="Every class the school teaches, with one division each (one per stream in Classes 11 and 12)." />
          {data.copySources.length > 0 && <Radio name="classes-source" label="Another academic year" checked={source === 'copy'} onChange={() => setSource('copy')} helper="Divisions, capacities, subjects and periods. Not students or class teachers." />}
        </RadioGroup>
        {source === 'copy' && <Select label="Copy from" value={fromYearId} onChange={(e) => setFromYearId(e.target.value)} options={data.copySources.map((s) => ({ value: s.id, label: s.name }))} />}
      </div>
    </Modal>
  );
}

/** Flow 6, screen 9: The capacity new divisions start with. */
export function DefaultsModal({ data, onClose }: { data: ClassesDto; onClose: () => void }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveDivisionDefaultsMutation();
  const [capacity, setCapacity] = useState(String(data.defaults.capacity));
  const [prePrimary, setPrePrimary] = useState(String(data.defaults.prePrimary));
  const [errors, setErrors] = useState<{ capacity?: string; prePrimary?: string }>({});
  const [error, setError] = useState<string | null>(null);

  const ok = (raw: string) => {
    const n = Number(raw);
    return Number.isInteger(n) && n >= CAPACITY_MIN && n <= CAPACITY_MAX;
  };

  const run = async () => {
    setError(null);
    const next = { capacity: ok(capacity) ? undefined : CAPACITY_ERROR, prePrimary: ok(prePrimary) ? undefined : CAPACITY_ERROR };
    setErrors(next);
    if (next.capacity || next.prePrimary) return;
    try {
      await save({ schoolId: data.schoolId, body: { capacity: Number(capacity), prePrimary: Number(prePrimary) } }).unwrap();
      toast('Default capacity saved');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal open onClose={onClose} locked={isLoading} title="Default capacity" description="New divisions start with these numbers. Divisions that already exist keep theirs." footer={footer(onClose, isLoading, 'Save', () => void run())}>
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField label="Classes 1 to 12" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} error={errors.capacity} />
        <TextField label="Pre-primary" inputMode="numeric" value={prePrimary} onChange={(e) => setPrePrimary(e.target.value)} error={errors.prePrimary} />
      </div>
    </Modal>
  );
}
