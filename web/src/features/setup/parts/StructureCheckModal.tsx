import { RotateCw } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { CheckItemDto, StructureCheckDto } from '@/api/dto/setup';
import { useCheckStructureMutation } from '@/api/endpoints/setup';
import { Alert, Badge, Button, Modal, Skeleton } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import styles from '../setup.module.css';

const HEADLINES: Record<StructureCheckDto['headline'], { text: string; tone: 'success' | 'warning' | 'danger' }> = {
  not_ready: { text: 'Not ready', tone: 'warning' },
  ready: { text: 'Structure ready', tone: 'success' },
  ready_with_warnings: { text: 'Structure ready with warnings', tone: 'success' },
  attention: { text: 'Needs attention', tone: 'danger' },
};

interface Props {
  open: boolean;
  onClose: () => void;
  schoolId: string;
  schoolName: string;
}

/** Flow 8, screen 4: what blocks Structure ready, and what is only a warning. Runs when it opens. */
export function StructureCheckModal({ open, onClose, schoolId, schoolName }: Props) {
  const [run, { data, isLoading, error, reset }] = useCheckStructureMutation();

  useEffect(() => {
    if (open) void run(schoolId);
    else reset();
    // run and reset are stable; the check runs once each time the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, schoolId]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Check structure"
      footer={
        <>
          <Button variant="secondary" iconLeft={<RotateCw size={16} aria-hidden="true" />} loading={isLoading} onClick={() => void run(schoolId)}>
            Check again
          </Button>
          <Button onClick={onClose}>Close</Button>
        </>
      }
    >
      {isLoading && !data && <Skeleton lines={4} />}
      {error && <Alert tone="danger">{errorMessage(error)}</Alert>}
      {data && <Result data={data} schoolName={schoolName} onNavigate={onClose} />}
    </Modal>
  );
}

function Result({ data, schoolName, onNavigate }: { data: StructureCheckDto; schoolName: string; onNavigate: () => void }) {
  const head = HEADLINES[data.headline];
  const ready = data.headline === 'ready' || data.headline === 'ready_with_warnings';
  return (
    <div className={styles.items}>
      <div className={styles.progressRow}>
        <Badge tone={head.tone}>{head.text}</Badge>
        <span className={styles.muted}>Checked {formatDateTime(data.checkedAt)}</span>
      </div>
      {data.headline === 'attention' && data.attentionStep && <Alert tone="warning">Needs attention: {data.attentionStep} is no longer complete.</Alert>}
      {ready && <Alert tone="success">{schoolName} is structure ready. All timetables are published.</Alert>}

      {data.blocking.length > 0 && (
        <section className={styles.group} aria-label="Blocking">
          <h3 className={styles.groupTitle}>Finish these first ({data.blocking.length})</h3>
          <Items items={data.blocking} onNavigate={onNavigate} />
        </section>
      )}
      {data.warnings.length > 0 && (
        <section className={styles.group} aria-label="Warnings">
          <h3 className={styles.groupTitle}>Warnings, these do not block ({data.warnings.length})</h3>
          <Items items={data.warnings} onNavigate={onNavigate} verb="Review" />
        </section>
      )}
      {data.blocking.length === 0 && data.warnings.length === 0 && <p className={styles.muted}>Nothing to fix.</p>}
    </div>
  );
}

function Items({ items, onNavigate, verb = 'Open' }: { items: CheckItemDto[]; onNavigate: () => void; verb?: string }) {
  return (
    <ul className={styles.checkList}>
      {items.map((i) => (
        <li key={i.key} className={styles.checkItem}>
          <div className={styles.checkText}>
            <strong>{i.title}</strong>
            <span className={styles.muted}>{i.text}</span>
          </div>
          <Link to={i.to} onClick={onNavigate} aria-label={`${verb} ${i.title}`}>
            {verb}
          </Link>
        </li>
      ))}
    </ul>
  );
}
