import type { CollectStudentDto } from '@/api/dto/collection';
import { Card, Checkbox, Switch } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import styles from '../fees.module.css';
import collect from '../collect.module.css';

interface Props {
  siblings: CollectStudentDto['siblings'];
  on: boolean;
  selected: string[];
  onToggle: (on: boolean) => void;
  onSelect: (id: string, on: boolean) => void;
}

/** One payment for brothers and sisters: tick a child to load their dues under their name. One receipt per child and receiving account. */
export function CollectFamily({ siblings, on, selected, onToggle, onSelect }: Props) {
  return (
    <Card>
      <div className={styles.stack}>
        <Switch label="Pay for brothers and sisters" checked={on} onChange={(e) => onToggle(e.target.checked)} helper="One payment, one receipt for each child and each receiving account." />
        {on && (
          <fieldset className={collect.family}>
            <legend className="sr-only">Brothers and sisters to include</legend>
            {siblings.map((s) => (
              <div key={s.id} className={collect.familyRow}>
                <Checkbox label={s.name} helper={s.className} checked={selected.includes(s.id)} onChange={(e) => onSelect(s.id, e.target.checked)} />
                <span className={styles.small}>{`Due now ${formatPaise(s.due)}`}</span>
              </div>
            ))}
          </fieldset>
        )}
      </div>
    </Card>
  );
}
