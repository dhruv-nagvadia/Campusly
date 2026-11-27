import type { DesignationDto } from '@/api/dto/staff';
import { Badge, Button, Modal } from '@/components/ui';
import styles from '../staff.module.css';

interface ReportingLinesModalProps {
  designations: DesignationDto[];
  onClose: () => void;
}

/** Flow 5, screen 6: Reporting lines. Who reports to whom, as a tree from the top designation down. */
export function ReportingLinesModal({ designations, onClose }: ReportingLinesModalProps) {
  const ids = new Set(designations.map((d) => d.id));
  const childrenOf = (id: string | null) => designations.filter((d) => (id === null ? !d.reportsToId || !ids.has(d.reportsToId) : d.reportsToId === id));
  const roots = childrenOf(null);

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Reporting lines"
      description="Each designation reports to one other designation. People inherit their manager from it."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <ul className={styles.tree} aria-label="Reporting lines">
        {roots.map((d) => (
          <Node key={d.id} d={d} childrenOf={childrenOf} depth={0} />
        ))}
      </ul>
    </Modal>
  );
}

function Node({ d, childrenOf, depth }: { d: DesignationDto; childrenOf: (id: string) => DesignationDto[]; depth: number }) {
  // A loop cannot be saved, but a long chain is cut off at 8 levels so a damaged file can never freeze the page.
  const kids = depth < 8 ? childrenOf(d.id) : [];
  return (
    <li>
      <span className={styles.treeNode}>
        <strong>{d.name}</strong>
        <span className={styles.small}>
          Level {d.level} · {d.staffCount} {d.staffCount === 1 ? 'person' : 'people'}
        </span>
        {d.juniorWarning && <Badge tone="warning">Reports to a junior level</Badge>}
      </span>
      {kids.length > 0 && (
        <ul className={styles.treeChildren}>
          {kids.map((k) => (
            <Node key={k.id} d={k} childrenOf={childrenOf} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
