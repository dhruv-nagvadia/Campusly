import { Plus, Trash2 } from 'lucide-react';
import type { ExamGroupsDto } from '@/api/dto/exams';
import { Alert, Badge, Button, Card, IconButton, Select, Switch, TextField } from '@/components/ui';
import { BOARD_LABELS, CLASS_KEYS, type Board } from '@/domain/school';
import { classLabel, keysOfBoard, type GroupDraft } from './settingsDraft';
import styles from '../examSettings.module.css';
import page from '../exams.module.css';

interface Props {
  groups: GroupDraft[];
  data: ExamGroupsDto;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (groups: GroupDraft[]) => void;
}

/** a6: the exam groups editor (name, board, classes from and to, No formal exams, readiness). Saved with its own button. */
export function ExamGroupsCard({ groups, data, errors, disabled, onChange }: Props) {
  const boards = [...new Set(data.classes.map((c) => c.board))] as Board[];
  const twoBoards = boards.length > 1;
  const set = (i: number, patch: Partial<GroupDraft>) => onChange(groups.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const placeIssues = Object.entries(errors).filter(([k]) => k.startsWith('unplaced.') || k.startsWith('twice.'));

  const add = () => {
    const board = boards[0] ?? 'CBSE';
    const keys = keysOfBoard(data.classes, board);
    const free = keys.find((k) => !groups.some((g) => g.board === board && CLASS_KEYS.indexOf(g.from) <= CLASS_KEYS.indexOf(k) && CLASS_KEYS.indexOf(k) <= CLASS_KEYS.indexOf(g.to))) ?? keys[0] ?? '1';
    onChange([...groups, { name: '', board, from: free, to: free, noFormalExams: false, exams: 0, locked: false, schemeName: null, readinessText: 'New group', classText: '' }]);
  };

  return (
    <Card title="Exam groups" className={styles.wide}>
      <div className={page.stack}>
        <p className={page.muted}>Classes that share one exam pattern are one group. Every class is in exactly one group. The grading scale, the term formula and the exam cell scope follow the group.</p>
        {errors.groups && <Alert tone="danger">{errors.groups}</Alert>}
        {placeIssues.length > 0 && (
          <Alert tone="warning">
            <ul className={page.list}>
              {placeIssues.map(([k, msg]) => (
                <li key={k} className={page.listItem}>
                  {msg}
                </li>
              ))}
            </ul>
          </Alert>
        )}
        <ul className={styles.groups} aria-label="Exam groups">
          {groups.map((g, i) => {
            const keys = keysOfBoard(data.classes, g.board);
            const classOff = disabled || g.locked;
            const removeBlock = g.exams > 0 ? `${g.name || 'This group'} has exams. Move or delete them first.` : null;
            const noExamsBlock = !g.noFormalExams && g.exams > 0 ? `${g.name || 'This group'} has exams. Move or delete them first.` : null;
            return (
              <li key={g.id ?? `new-${i}`} className={styles.groupRow}>
                <TextField className={styles.span} label="Name" required value={g.name} maxLength={data.limits.nameMax} autoComplete="off" disabled={disabled} onChange={(e) => set(i, { name: e.target.value })} error={errors[`groups.${i}.name`]} />
                {twoBoards && (
                  <Select
                    label="Board"
                    value={g.board}
                    disabled={classOff}
                    onChange={(e) => {
                      const board = e.target.value as Board;
                      const k = keysOfBoard(data.classes, board);
                      set(i, { board, from: k[0] ?? g.from, to: k[0] ?? g.to });
                    }}
                    options={boards.map((b) => ({ value: b, label: BOARD_LABELS[b] }))}
                  />
                )}
                <Select label="From class" value={g.from} disabled={classOff} onChange={(e) => set(i, { from: e.target.value as GroupDraft['from'] })} options={keys.map((k) => ({ value: k, label: classLabel(k) }))} error={errors[`groups.${i}.classKeys`]} />
                <Select label="To class" value={g.to} disabled={classOff} onChange={(e) => set(i, { to: e.target.value as GroupDraft['to'] })} options={keys.map((k) => ({ value: k, label: classLabel(k) }))} />
                <div className={styles.span}>
                  <Switch label="No formal exams" checked={g.noFormalExams} disabled={disabled || !!noExamsBlock} onChange={(e) => set(i, { noFormalExams: e.target.checked })} helper={noExamsBlock ?? undefined} />
                </div>
                {g.locked && <p className={`${page.small} ${styles.span}`}>{`Marks entry has started for ${g.classText || g.name}. The classes cannot change.`}</p>}
                <div className={styles.rowFoot}>
                  <span className={page.tags}>
                    <Badge tone={g.readinessText === 'Ready for marks entry' ? 'success' : g.noFormalExams ? 'neutral' : 'warning'}>{g.readinessText}</Badge>
                    {g.schemeName && <span className={page.small}>{`Scale: ${g.schemeName}`}</span>}
                    <span className={page.small}>{g.id ? `${g.exams} ${g.exams === 1 ? 'exam' : 'exams'}` : 'New group'}</span>
                  </span>
                  <span>
                    <IconButton label={`Remove group ${g.name || i + 1}`} icon={<Trash2 size={18} />} disabled={disabled || !!removeBlock} onClick={() => onChange(groups.filter((_, j) => j !== i))} />
                  </span>
                </div>
                {removeBlock && <p className={`${page.small} ${styles.span}`}>{removeBlock}</p>}
              </li>
            );
          })}
        </ul>
        <div>
          <Button variant="secondary" size="sm" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={disabled || groups.length >= data.limits.groupsMax} onClick={add}>
            Add group
          </Button>
        </div>
      </div>
    </Card>
  );
}
