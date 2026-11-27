import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { StructureEditorDto, StructureInput } from '@/api/dto/fees';
import { Alert, Button, Card, Checkbox, IconButton, Radio, RadioGroup, Switch, TextField } from '@/components/ui';
import {
  frcCheck,
  generateInstalments,
  INSTALMENT_PLANS,
  PLAN_LABELS,
  splitAcross,
  toPaise,
  toRupees,
  type HeadBilling,
  type HeadType,
  type InstalmentPlan,
} from '@/domain/fees';
import { formatDate, formatPaise } from '@/lib/format';
import { AMOUNT_ERROR, structureProblems } from '@/lib/validationFees';
import { FRC_REASON } from './StructureBits';
import styles from '../fees.module.css';

/** Amounts as typed, in rupees, per head. An empty category cell means "use the base amount". */
export interface Cell {
  base: string;
  boarder: string;
  staffWard: string;
}

export interface FormState {
  name: string;
  classIds: string[];
  plan: InstalmentPlan;
  dueDates: string[];
  cells: Record<string, Cell>;
  cats: { boarder: boolean; staffWard: boolean };
  frcApplies: boolean;
  frcAmount: string;
  frcOrder: string;
}

type HeadRow = StructureEditorDto['heads'][number];

const EMPTY: Cell = { base: '', boarder: '', staffWard: '' };
const rupeeStr = (paise: number | null | undefined): string => (paise === null || paise === undefined ? '' : String(toRupees(paise)));
const rupeesOk = (v: string): boolean => v === '' || /^\d{1,7}$/.test(v);

/** The starting state of the form: a blank structure, or the one being edited. */
export function initialForm(ed: StructureEditorDto): FormState {
  const s = ed.structure;
  if (!s) {
    return {
      name: '',
      classIds: [],
      plan: ed.defaults.plan,
      dueDates: ed.defaults.instalments.map((i) => i.due),
      cells: {},
      cats: { boarder: false, staffWard: false },
      frcApplies: false,
      frcAmount: '',
      frcOrder: '',
    };
  }
  return {
    name: s.name,
    classIds: s.classes.map((c) => c.id),
    plan: s.plan,
    dueDates: s.instalments.map((i) => i.due),
    cells: Object.fromEntries(s.rows.map((r) => [r.headId, { base: rupeeStr(r.base), boarder: rupeeStr(r.boarder), staffWard: rupeeStr(r.staffWard) }])),
    cats: { boarder: s.categories.includes('boarder'), staffWard: s.categories.includes('staff_ward') },
    frcApplies: s.frc.applies,
    frcAmount: rupeeStr(s.frc.amount),
    frcOrder: s.frc.order ?? '',
  };
}

export interface Totals {
  compulsory: number;
  oneTime: number;
  over: number;
  state: 'within' | 'above' | 'none';
}

const base = (c: Cell | undefined): number => (c && /^\d+$/.test(c.base) ? toPaise(Number(c.base)) : 0);

/** The three totals, always separate, and the FRC line (paise). */
export function totalsOf(f: FormState, heads: HeadRow[]): Totals {
  let compulsory = 0;
  let oneTime = 0;
  for (const h of heads) {
    if (h.type === 'Compulsory') compulsory += base(f.cells[h.id]);
    else if (h.type === 'One-time') oneTime += base(f.cells[h.id]);
  }
  const limit = f.frcAmount !== '' && /^\d+$/.test(f.frcAmount) ? toPaise(Number(f.frcAmount)) : undefined;
  const c = frcCheck(f.frcApplies, compulsory, limit);
  return { compulsory, oneTime, over: c.over, state: !f.frcApplies ? 'none' : c.ok ? 'within' : 'above' };
}

/** What is saved: whole rupees become paise, empty cells are left out. */
export function toInput(f: FormState, heads: HeadRow[], yearId: string | undefined): StructureInput {
  const amounts: StructureInput['amounts'] = [];
  for (const h of heads) {
    const c = f.cells[h.id];
    if (!c) continue;
    if (c.base !== '') amounts.push({ headId: h.id, category: 'base', amount: toPaise(Number(c.base)) });
    if (f.cats.boarder && c.boarder !== '') amounts.push({ headId: h.id, category: 'boarder', amount: toPaise(Number(c.boarder)) });
    if (f.cats.staffWard && c.staffWard !== '') amounts.push({ headId: h.id, category: 'staff_ward', amount: toPaise(Number(c.staffWard)) });
  }
  const frcAmount = f.frcApplies && /^\d+$/.test(f.frcAmount) ? toPaise(Number(f.frcAmount)) : undefined;
  return {
    ...(yearId ? { yearId } : {}),
    name: f.name.trim(),
    classIds: f.classIds,
    plan: f.plan,
    dueDates: f.dueDates,
    amounts,
    frcApplies: f.frcApplies,
    ...(frcAmount !== undefined ? { frcAmount } : {}),
    ...(f.frcApplies && f.frcOrder.trim() ? { frcOrder: f.frcOrder.trim() } : {}),
  };
}

/** The same checks as the server, keyed by field. */
export function problemsOf(f: FormState, heads: HeadRow[], ed: StructureEditorDto): Record<string, string> {
  const types = new Map<string, HeadType>(heads.map((h) => [h.id, h.type]));
  const out = structureProblems(toInput(f, heads, undefined), types, { start: ed.yearStart, end: ed.yearEnd });
  for (const h of heads) {
    const c = f.cells[h.id];
    if (c && !(rupeesOk(c.base) && rupeesOk(c.boarder) && rupeesOk(c.staffWard))) {
      out.amounts = AMOUNT_ERROR;
      break;
    }
  }
  return out;
}

export function useStructureForm(ed: StructureEditorDto) {
  const [form, setForm] = useState<FormState>(() => initialForm(ed));
  const heads = useMemo<HeadRow[]>(() => {
    const listed = new Set(ed.heads.map((h) => h.id));
    const extra: HeadRow[] = (ed.structure?.rows ?? []).filter((r) => !listed.has(r.headId)).map((r) => ({ id: r.headId, name: r.name, code: r.code, type: r.type, billing: r.billing }));
    return [...ed.heads, ...extra];
  }, [ed]);
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const setCell = (headId: string, key: keyof Cell, value: string) =>
    setForm((f) => ({ ...f, cells: { ...f.cells, [headId]: { ...(f.cells[headId] ?? EMPTY), [key]: value.replace(/[^\d]/g, '') } } }));
  const setPlan = (plan: InstalmentPlan) => setForm((f) => ({ ...f, plan, dueDates: generateInstalments(plan, ed.yearStart).map((i) => i.due) }));
  const totals = totalsOf(form, heads);
  return { form, set, setCell, setPlan, heads, totals };
}

export type StructureForm = ReturnType<typeof useStructureForm>;

/* ---------- sections ---------- */

interface SectionProps {
  f: StructureForm;
  ed: StructureEditorDto;
  errors: Record<string, string>;
  /** Everything read only (a locked structure opened to look at). */
  readOnly?: boolean;
}

export function NameSection({ f, ed, errors, readOnly }: SectionProps) {
  return (
    <Card title="Name">
      <div className={styles.pair}>
        <TextField label="Name" required maxLength={70} value={f.form.name} onChange={(e) => f.set({ name: e.target.value })} error={errors.name} disabled={readOnly} helper="For example, Classes 6 to 8" />
        <TextField label="Academic year" value={ed.year.name} readOnly disabled helper="The year is fixed once the structure is created." />
      </div>
    </Card>
  );
}

export function ClassesSection({ f, ed, errors, readOnly }: SectionProps) {
  const toggle = (id: string) => f.set({ classIds: f.form.classIds.includes(id) ? f.form.classIds.filter((x) => x !== id) : [...f.form.classIds, id] });
  return (
    <Card title="Classes">
      <div className={styles.stack}>
        <div className={styles.classGrid} role="group" aria-label="Classes">
          {ed.classes.map((c) => (
            <Checkbox key={c.id} label={c.label} checked={f.form.classIds.includes(c.id)} disabled={readOnly || !!c.takenBy} helper={c.takenBy ?? undefined} onChange={() => toggle(c.id)} />
          ))}
        </div>
        {ed.classes.some((c) => c.takenBy) && <p className={styles.small}>Greyed classes already have a structure this year</p>}
        {errors.classIds && (
          <p role="alert" style={{ margin: 0, color: 'var(--color-danger-text)', fontSize: 'var(--font-size-sm)' }}>
            {errors.classIds}
          </p>
        )}
      </div>
    </Card>
  );
}

export function PlanSection({ f, ed, errors, readOnly, lockPlan }: SectionProps & { lockPlan?: boolean }) {
  const instalments = generateInstalments(f.form.plan, ed.yearStart);
  return (
    <Card title="Instalment plan">
      <div className={styles.stack}>
        <RadioGroup legend="Plan" inline>
          {INSTALMENT_PLANS.map((p) => (
            <Radio key={p} name="plan" label={PLAN_LABELS[p]} checked={f.form.plan === p} disabled={readOnly || lockPlan} onChange={() => f.setPlan(p)} />
          ))}
        </RadioGroup>
        <div className={styles.dueGrid}>
          {instalments.map((i, n) => (
            <TextField
              key={i.no}
              label={i.label}
              type="date"
              min={ed.yearStart}
              max={ed.yearEnd}
              value={f.form.dueDates[n] ?? ''}
              disabled={readOnly}
              error={errors[`dueDates.${n}`]}
              helper={`Due ${f.form.dueDates[n] ? formatDate(f.form.dueDates[n] as string) : ''}`.trim()}
              onChange={(e) => f.set({ dueDates: f.form.dueDates.map((d, x) => (x === n ? e.target.value : d)) })}
            />
          ))}
        </div>
        {errors.dueDates && <Alert tone="danger">{errors.dueDates}</Alert>}
      </div>
    </Card>
  );
}

const CAT_LABEL: Record<'boarder' | 'staffWard', string> = { boarder: 'Boarder', staffWard: 'Staff ward' };

export function AmountsSection({ f, errors, readOnly, changed }: SectionProps & { ed?: StructureEditorDto; changed?: (headId: string, key: keyof Cell) => boolean }) {
  const cols = (['boarder', 'staffWard'] as const).filter((k) => f.form.cats[k]);
  const addable = (['boarder', 'staffWard'] as const).filter((k) => !f.form.cats[k]);
  const cell = (h: HeadRow, key: keyof Cell, label: string) => (
    <TextField
      label={`${h.name}, ${label}`}
      hideLabel
      className={styles.amountInput}
      inputMode="numeric"
      value={f.form.cells[h.id]?.[key] ?? ''}
      disabled={readOnly}
      prefixNode="₹"
      placeholder={key === 'base' ? '0' : 'Base'}
      onChange={(e) => f.setCell(h.id, key, e.target.value)}
    />
  );
  const hl = (h: HeadRow, key: keyof Cell): string | undefined => (changed?.(h.id, key) ? 'var(--color-warning-soft)' : undefined);
  return (
    <Card
      title="Amounts"
      actions={
        !readOnly && addable.length > 0 ? (
          <span className={styles.inline}>
            {addable.map((k) => (
              <Button key={k} size="sm" variant="secondary" iconLeft={<Plus size={14} aria-hidden="true" />} onClick={() => f.set({ cats: { ...f.form.cats, [k]: true } })}>
                Add category column: {CAT_LABEL[k]}
              </Button>
            ))}
          </span>
        ) : undefined
      }
    >
      <div className={styles.stack}>
        {errors.amounts && <Alert tone="danger">{errors.amounts}</Alert>}
        {f.heads.length === 0 ? (
          <Alert tone="info">There are no active compulsory or one-time fee heads. Add them in Fee heads first.</Alert>
        ) : (
          <div className={styles.tableScroll}>
            <table className={styles.amountTable}>
              <caption className="sr-only">Amounts per year by fee head</caption>
              <thead>
                <tr>
                  <th scope="col">Fee head</th>
                  <th scope="col">Base</th>
                  {cols.map((k) => (
                    <th key={k} scope="col">
                      <span className={styles.inline}>
                        {CAT_LABEL[k]}
                        {!readOnly && <IconButton label={`Remove the ${CAT_LABEL[k]} column`} icon={<X size={14} />} size="sm" onClick={() => f.set({ cats: { ...f.form.cats, [k]: false } })} />}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {f.heads.map((h) => (
                  <tr key={h.id}>
                    <th scope="row" style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}>
                      <span className={styles.cellName}>
                        <strong>{h.name}</strong>
                        <span className={styles.small}>{h.type === 'One-time' ? 'One-time · new students only' : (h.billing as HeadBilling)}</span>
                      </span>
                    </th>
                    <td style={{ background: hl(h, 'base') }}>{cell(h, 'base', 'base')}</td>
                    {cols.map((k) => (
                      <td key={k} style={{ background: hl(h, k) }}>
                        {cell(h, k, CAT_LABEL[k])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={styles.small}>Amounts are for the whole year, in whole rupees. A category cell left empty uses the base amount. Per-instalment heads are split evenly, rounded down to ₹ 10, with the remainder in the last instalment.</p>
      </div>
    </Card>
  );
}

export function SplitSection({ f, ed }: SectionProps) {
  const count = generateInstalments(f.form.plan, ed.yearStart).length;
  const rows = f.heads.filter((h) => base(f.form.cells[h.id]) > 0);
  if (rows.length === 0) return null;
  return (
    <Card title="Split by instalment">
      <div className={styles.tableScroll}>
        <table className={styles.lineTable}>
          <thead>
            <tr>
              <th scope="col">Fee head</th>
              {generateInstalments(f.form.plan, ed.yearStart).map((i) => (
                <th key={i.no} scope="col" className={styles.right}>
                  {i.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => {
              const amount = base(f.form.cells[h.id]);
              const parts = h.billing === 'Per instalment' ? splitAcross(amount, count) : Array.from({ length: count }, (_, i) => (i === 0 ? amount : 0));
              return (
                <tr key={h.id}>
                  <th scope="row" style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}>
                    {h.name}
                  </th>
                  {parts.map((p, i) => (
                    <td key={i} className={`${styles.right} ${styles.num}`}>
                      {p > 0 ? formatPaise(p) : '-'}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function FrcSection({ f, errors, readOnly }: SectionProps) {
  return (
    <Card title="FRC">
      <div className={styles.stack}>
        <Switch label="FRC applies" checked={f.form.frcApplies} disabled={readOnly} onChange={(e) => f.set({ frcApplies: e.target.checked })} helper="Switch it off if this school has no FRC-approved fee. Submit for review is then never blocked." />
        {f.form.frcApplies && (
          <div className={styles.pair}>
            <TextField label="FRC-approved annual fee" required inputMode="numeric" prefixNode="₹" value={f.form.frcAmount} disabled={readOnly} error={errors.frcAmount} onChange={(e) => f.set({ frcAmount: e.target.value.replace(/[^\d]/g, '') })} />
            <TextField label="FRC order reference" maxLength={60} value={f.form.frcOrder} disabled={readOnly} onChange={(e) => f.set({ frcOrder: e.target.value })} />
          </div>
        )}
      </div>
    </Card>
  );
}

export function TotalsSection({ f }: Pick<SectionProps, 'f'>) {
  const t = f.totals;
  return (
    <Card title="Totals">
      <div className={styles.stack}>
        <dl className={styles.totals}>
          <div>
            <dt>Annual fee (compulsory)</dt>
            <dd>{formatPaise(t.compulsory)}</dd>
          </div>
          <div>
            <dt>One-time (new students only)</dt>
            <dd>{formatPaise(t.oneTime)}</dd>
          </div>
        </dl>
        {t.state === 'above' ? <Alert tone="danger">{`Above by ${formatPaise(t.over)}. ${FRC_REASON}`}</Alert> : t.state === 'within' ? <Alert tone="success">Within the FRC-approved fee</Alert> : <p className={styles.small}>FRC not applied</p>}
      </div>
    </Card>
  );
}
