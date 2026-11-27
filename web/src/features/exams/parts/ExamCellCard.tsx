import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ExamSettingsDto } from '@/api/dto/exams';
import { Button, Card, Checkbox, IconButton, Radio, RadioGroup, Select, TextField } from '@/components/ui';
import type { MemberDraft } from './settingsDraft';
import styles from '../examSettings.module.css';
import page from '../exams.module.css';

interface Props {
  data: ExamSettingsDto;
  members: MemberDraft[];
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (members: MemberDraft[]) => void;
}

/** a6: who has exam rights: the read-only list by role, the named members with their scope, and Add member. */
export function ExamCellCard({ data, members, errors, disabled, onChange }: Props) {
  const [search, setSearch] = useState('');
  const [pick, setPick] = useState('');
  const named = new Set(members.map((m) => m.staffId));
  const q = search.trim().toLowerCase();
  const choices = data.staffChoices.filter((s) => !named.has(s.staffId) && (!q || `${s.name} ${s.designation}`.toLowerCase().includes(q)));
  const atLimit = members.length >= data.limits.membersMax;
  const set = (i: number, patch: Partial<MemberDraft>) => onChange(members.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  const add = () => {
    const s = data.staffChoices.find((x) => x.staffId === pick);
    if (!s) return;
    onChange([...members, { staffId: s.staffId, name: s.name, designation: s.designation, scopeKind: 'whole', groupIds: [] }]);
    setPick('');
    setSearch('');
  };

  return (
    <Card title="Exam cell">
      <div className={page.stack}>
        <p className={page.muted}>A named person keeps their own role and menu. They can set up exams for the groups chosen. Only the Principal marks a scale or formula Ready.</p>
        <div className={page.tight}>
          <p className={page.legend}>Exam rights by role</p>
          <ul className={page.list}>
            {data.leaders.map((l) => (
              <li key={`${l.name}-${l.roleText}`} className={page.listItem}>{`${l.name}: ${l.roleText}, ${l.scopeText}`}</li>
            ))}
          </ul>
        </div>

        <div className={page.tight}>
          <p className={page.legend}>Named members</p>
          {errors.members && (
            <p role="alert" className={page.danger}>
              {errors.members}
            </p>
          )}
          {members.length === 0 ? (
            <p className={page.muted}>Nobody is named. The Vice Principal and the leaders already have exam rights.</p>
          ) : (
            <ul className={styles.groups} aria-label="Named members">
              {members.map((m, i) => (
                <li key={m.staffId} className={styles.member}>
                  <div className={styles.memberHead}>
                    <div className={styles.who}>
                      <strong>{m.name}</strong>
                      <span className={page.small}>{m.designation}</span>
                    </div>
                    <IconButton label={`Remove ${m.name}`} icon={<Trash2 size={18} />} disabled={disabled} onClick={() => onChange(members.filter((_, j) => j !== i))} />
                  </div>
                  {errors[`members.${i}.staffId`] && (
                    <p role="alert" className={page.danger}>
                      {errors[`members.${i}.staffId`]}
                    </p>
                  )}
                  <RadioGroup legend={`Scope of ${m.name}`} error={errors[`members.${i}.scope`]}>
                    <Radio name={`scope-${m.staffId}`} label="Whole school" checked={m.scopeKind === 'whole'} disabled={disabled} onChange={() => set(i, { scopeKind: 'whole', groupIds: [] })} />
                    <Radio name={`scope-${m.staffId}`} label="Chosen exam groups" checked={m.scopeKind === 'groups'} disabled={disabled} onChange={() => set(i, { scopeKind: 'groups' })} />
                  </RadioGroup>
                  {m.scopeKind === 'groups' && (
                    <fieldset className={page.group}>
                      <legend className={page.legend}>{`Exam groups of ${m.name}`}</legend>
                      <ul className={page.ticks}>
                        {data.groups.map((g) => (
                          <li key={g.id}>
                            <Checkbox label={g.name} checked={m.groupIds.includes(g.id)} disabled={disabled} onChange={(e) => set(i, { groupIds: e.target.checked ? [...m.groupIds, g.id] : m.groupIds.filter((x) => x !== g.id) })} />
                          </li>
                        ))}
                      </ul>
                    </fieldset>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.addRow}>
          <TextField label="Search staff" type="search" autoComplete="off" value={search} disabled={disabled || atLimit} onChange={(e) => setSearch(e.target.value)} />
          <Select
            label="Staff member"
            value={pick}
            placeholder={choices.length === 0 ? 'No one to add' : 'Choose a person'}
            disabled={disabled || atLimit || choices.length === 0}
            onChange={(e) => setPick(e.target.value)}
            options={choices.slice(0, 100).map((s) => ({ value: s.staffId, label: `${s.name}, ${s.designation}` }))}
          />
          <Button variant="secondary" disabled={disabled || atLimit || !pick} onClick={add}>
            Add member
          </Button>
        </div>
        {atLimit && <p className={page.small}>{`At most ${data.limits.membersMax} people can be named.`}</p>}
      </div>
    </Card>
  );
}
