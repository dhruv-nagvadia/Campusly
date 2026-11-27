import { useLayoutEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Checkbox, DataTable, Select, Skeleton, TextField, type Column } from '@/components/ui';
import { formatDate, formatPaise } from '@/lib/format';
import type { Group, LineView } from '../collectModel';
import styles from '../fees.module.css';
import collect from '../collect.module.css';

/** The list is a table from this width up and cards below it (the 640 breakpoint, measured on the list itself so the side column is counted). */
const WIDE = 640;

function useWide() {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWide(el.getBoundingClientRect().width >= WIDE);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, wide };
}

/* ---------- quick pickers ---------- */

interface QuickProps {
  upTo: { no: number; label: string; amount: number }[];
  upToValue: string;
  amountText: string;
  amountError?: string | undefined;
  covers: string[];
  onUpTo: (no: number) => void;
  onAll: () => void;
  onClear: () => void;
  onAmount: (text: string) => void;
}

/** Collect up to an instalment, pay all dues, clear, or type one amount that is spread over the lines in order. */
export function CollectQuick({ upTo, upToValue, amountText, amountError, covers, onUpTo, onAll, onClear, onAmount }: QuickProps) {
  return (
    <div className={styles.stack}>
      <div className={collect.quick}>
        {upTo.length > 0 && (
          <Select
            label="Collect up to"
            value={upToValue}
            placeholder="Pick an instalment"
            onChange={(e) => onUpTo(Number(e.target.value))}
            options={upTo.map((o) => ({ value: String(o.no), label: `Up to ${o.label} (${formatPaise(o.amount)})` }))}
          />
        )}
        <TextField
          label="Pay an amount"
          prefixNode="₹"
          inputMode="numeric"
          autoComplete="off"
          value={amountText}
          onChange={(e) => onAmount(e.target.value.replace(/[^\d]/g, ''))}
          error={amountError}
          helper="Spread over the lines in order: opening balance, due date, instalment."
        />
      </div>
      {covers.length > 0 && (
        <ul className={collect.covers} aria-label="Lines this amount covers">
          {covers.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
      <div className={collect.quickButtons}>
        <Button variant="secondary" onClick={onAll}>
          Pay all dues
        </Button>
        <Button variant="ghost" onClick={onClear}>
          Clear
        </Button>
      </div>
    </div>
  );
}

/* ---------- lines ---------- */

export interface ChildBlock {
  id: string;
  name: string;
  status: 'ready' | 'loading' | 'error';
  message?: string;
  /** The child cannot be collected for now: no lines, only the reason. */
  reason?: string | null;
  groups: Group[];
  onRetry?: () => void;
}

interface LinesProps {
  blocks: ChildBlock[];
  /** More than one child: every child gets a name above their lines. */
  family: boolean;
  submitted: boolean;
  onTickMany: (itemIds: string[], on: boolean) => void;
  onText: (itemId: string, text: string) => void;
}

const lineName = (v: LineView) => `${v.line.headName}, ${v.line.period}`;
const shownError = (v: LineView, submitted: boolean) => v.over ?? (submitted ? v.missing : null) ?? undefined;

export function CollectLines({ blocks, family, submitted, onTickMany, onText }: LinesProps) {
  const { ref, wide } = useWide();
  return (
    <div ref={ref} className={collect.linesBox}>
      {blocks.map((b) => (
        <section key={b.id} className={collect.child} aria-label={family ? b.name : 'Open fee lines'}>
          {family && <h3 className={collect.childTitle}>{b.name}</h3>}
          {b.status === 'loading' && <Skeleton lines={3} />}
          {b.status === 'error' && (
            <Alert
              tone="danger"
              action={
                b.onRetry && (
                  <Button size="sm" variant="secondary" onClick={b.onRetry}>
                    Try again
                  </Button>
                )
              }
            >
              {b.message}
            </Alert>
          )}
          {b.status === 'ready' && b.reason && <Alert tone="warning">{b.reason}</Alert>}
          {b.status === 'ready' && !b.reason && b.groups.length === 0 && <p className={styles.muted}>Nothing is due.</p>}
          {b.status === 'ready' && !b.reason && b.groups.map((g) => <GroupBlock key={g.key} group={g} wide={wide} submitted={submitted} onTickMany={onTickMany} onText={onText} />)}
        </section>
      ))}
    </div>
  );
}

interface GroupProps {
  group: Group;
  wide: boolean;
  submitted: boolean;
  onTickMany: (itemIds: string[], on: boolean) => void;
  onText: (itemId: string, text: string) => void;
}

function GroupBlock({ group, wide, submitted, onTickMany, onText }: GroupProps) {
  const ids = group.views.map((v) => v.line.itemId);
  return (
    <div className={collect.group}>
      <div className={collect.groupHead}>
        <Checkbox
          label={
            <>
              <strong>{group.title}</strong>
              <span className="sr-only">, select all lines</span>
            </>
          }
          checked={group.allTicked}
          onChange={(e) => onTickMany(ids, e.target.checked)}
        />
        <span className={collect.groupBalance}>{`Balance ${formatPaise(group.balance)}`}</span>
      </div>
      {wide ? <LinesTable views={group.views} caption={group.title} submitted={submitted} onTickMany={onTickMany} onText={onText} /> : <LinesCards views={group.views} submitted={submitted} onTickMany={onTickMany} onText={onText} />}
    </div>
  );
}

interface ViewsProps {
  views: LineView[];
  submitted: boolean;
  onTickMany: (itemIds: string[], on: boolean) => void;
  onText: (itemId: string, text: string) => void;
}

function PayBox({ v, submitted, onText }: { v: LineView; submitted: boolean; onText: (id: string, text: string) => void }) {
  return (
    <TextField
      className={collect.payCell}
      label={`Pay now, ${lineName(v)}`}
      hideLabel
      prefixNode="₹"
      inputMode="decimal"
      autoComplete="off"
      placeholder={String(v.line.balance / 100)}
      value={v.text}
      onChange={(e) => onText(v.line.itemId, e.target.value.replace(/[^\d.]/g, ''))}
      error={shownError(v, submitted)}
    />
  );
}

function LinesTable({ views, caption, submitted, onTickMany, onText }: ViewsProps & { caption: string }) {
  const money = (n: number) => <span className={styles.num}>{formatPaise(n)}</span>;
  const columns: Column<LineView>[] = [
    {
      key: 'tick',
      header: 'Pay',
      cell: (v) => <Checkbox label={<span className="sr-only">{`Pay ${lineName(v)}`}</span>} checked={v.ticked} onChange={(e) => onTickMany([v.line.itemId], e.target.checked)} />,
    },
    {
      key: 'head',
      header: 'Head',
      cell: (v) => (
        <span className={collect.headCell}>
          <strong>{v.line.headName}</strong>
          {v.line.overdue && <Badge tone="danger">Overdue</Badge>}
        </span>
      ),
    },
    { key: 'due', header: 'Due date', cell: (v) => <span className={styles.num}>{formatDate(v.line.due)}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (v) => money(v.line.amount) },
    { key: 'concession', header: 'Concession', align: 'right', cell: (v) => money(v.line.concession) },
    { key: 'paid', header: 'Paid', align: 'right', cell: (v) => money(v.line.paid) },
    { key: 'balance', header: 'Balance', align: 'right', cell: (v) => <strong className={styles.num}>{formatPaise(v.line.balance)}</strong> },
    { key: 'pay', header: 'Pay now', cell: (v) => <PayBox v={v} submitted={submitted} onText={onText} /> },
  ];
  return (
    <div className={collect.linesTable}>
      <DataTable caption={`Open fee lines, ${caption}`} columns={columns} rows={views} rowKey={(v) => v.line.itemId} />
    </div>
  );
}

function LinesCards({ views, submitted, onTickMany, onText }: ViewsProps) {
  return (
    <div className={collect.cards}>
      {views.map((v) => (
        <div key={v.line.itemId} className={`${collect.lineCard}${v.ticked ? ` ${collect.lineCardOn}` : ''}`}>
          <div className={collect.lineCardTop}>
            <Checkbox label={<strong>{v.line.headName}</strong>} checked={v.ticked} onChange={(e) => onTickMany([v.line.itemId], e.target.checked)} />
            {v.line.overdue && <Badge tone="danger">Overdue</Badge>}
          </div>
          <dl className={collect.cardValues}>
            <div>
              <dt>Due date</dt>
              <dd>{formatDate(v.line.due)}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>{formatPaise(v.line.amount)}</dd>
            </div>
            {v.line.concession > 0 && (
              <div>
                <dt>Concession</dt>
                <dd>{formatPaise(v.line.concession)}</dd>
              </div>
            )}
            {v.line.paid > 0 && (
              <div>
                <dt>Paid</dt>
                <dd>{formatPaise(v.line.paid)}</dd>
              </div>
            )}
            <div>
              <dt>Balance</dt>
              <dd>
                <strong>{formatPaise(v.line.balance)}</strong>
              </dd>
            </div>
          </dl>
          <TextField
            label="Pay now"
            prefixNode="₹"
            inputMode="decimal"
            autoComplete="off"
            placeholder={String(v.line.balance / 100)}
            value={v.text}
            onChange={(e) => onText(v.line.itemId, e.target.value.replace(/[^\d.]/g, ''))}
            error={shownError(v, submitted)}
          />
        </div>
      ))}
    </div>
  );
}
