import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { MatrixDto, MatrixRowDto } from '@/api/dto/approvals';
import { useSaveApprovalRulesMutation } from '@/api/endpoints/approvals';
import { Alert, Badge, Button, Card, Select, TextField, useToast } from '@/components/ui';
import { isLeaveAction, WHOLE_DAYS_ERROR, type StepKind } from '@/domain/approvals';
import { serverFields } from '../../students/forms';
import styles from '../approvals.module.css';

/** The three chains the Owner can pick for leave (screen 4 of Flow 13a). The last step is always the Principal or a Trustee. */
const CHAINS: { value: string; label: string; steps: StepKind[] }[] = [
  { value: 'rh', label: 'Reporting head only', steps: ['reporting_head'] },
  { value: 'rh_p', label: 'Reporting head, then Principal', steps: ['reporting_head', 'principal'] },
  { value: 'rh_p_t', label: 'Reporting head, Principal, then Trustee', steps: ['reporting_head', 'principal', 'trustee'] },
];
const CHAIN_OPTIONS = CHAINS.map((c) => ({ value: c.value, label: c.label }));

const chainKey = (steps: StepKind[] | undefined, role: string): string => {
  const found = CHAINS.find((c) => steps && c.steps.length === steps.length && c.steps.every((s, i) => s === steps[i]));
  return found?.value ?? (role === 'trustee' ? 'rh_p_t' : 'rh_p');
};

interface LeaveForm {
  limit: string;
  upTo: string;
  above: string;
}

function formOf(row: MatrixRowDto): LeaveForm {
  const first = row.bands[0];
  const second = row.bands[1];
  return {
    limit: first && first.upTo !== null ? String(first.upTo) : '30',
    upTo: chainKey(first?.steps, first?.role ?? 'principal'),
    above: chainKey((second ?? first)?.steps, (second ?? first)?.role ?? 'trustee'),
  };
}

const chainOf = (key: string): { steps: StepKind[]; role: 'principal' | 'trustee' } => {
  const c = CHAINS.find((x) => x.value === key) ?? (CHAINS[1] as (typeof CHAINS)[number]);
  return { steps: c.steps, role: c.steps[c.steps.length - 1] === 'trustee' ? 'trustee' : 'principal' };
};

/** Flow 13a, screen 4: the days limit and the chain for staff leave. Owner edits; others read. */
export function LeaveRulesCard({ data }: { data: MatrixDto }) {
  const row = data.rows.find((r) => r.action === 'leave');
  if (!row) return null;
  return <Editor key={JSON.stringify(row.bands)} row={row} locked={!data.can.edit} reason={data.reason} others={data.rows.filter((r) => isLeaveAction(r.action) && r.action !== 'leave')} />;
}

function Editor({ row, locked, reason, others }: { row: MatrixRowDto; locked: boolean; reason: string | null; others: MatrixRowDto[] }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveApprovalRulesMutation();
  const initial = formOf(row);
  const [form, setForm] = useState<LeaveForm>(initial);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const limit = form.limit.trim();

  const submit = async () => {
    setFormError(null);
    if (!/^\d{1,3}$/.test(limit) || Number(limit) < 1) {
      setError(WHOLE_DAYS_ERROR);
      return;
    }
    setError(undefined);
    const a = chainOf(form.upTo);
    const b = chainOf(form.above);
    try {
      await save({ rows: [{ action: 'leave', otpAbove: 0, bands: [{ upTo: Number(limit), role: a.role, steps: a.steps }, { upTo: null, role: b.role, steps: b.steps }] }] }).unwrap();
      toast('Leave approval rule saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) setError(Object.values(fields)[0]);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Card>
      <div className={styles.stack}>
        <div className={styles.inline}>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-lg)' }}>Staff leave</h2>
          <Badge tone="neutral">Counted in days</Badge>
        </div>
        <p className={styles.muted}>The reporting head is found from the person's designation and department. Leave never needs an OTP. A Principal's own leave goes to a Trustee.</p>
        {locked && reason && <Alert tone="info">{reason}</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}
        <div className={styles.bandStack}>
          <div className={styles.bandLine}>
            <TextField
              label="Up to this many days"
              inputMode="numeric"
              value={form.limit}
              disabled={locked}
              error={error}
              onChange={(e) => {
                setError(undefined);
                setForm((f) => ({ ...f, limit: e.target.value.replace(/[^\d]/g, '') }));
              }}
            />
            <Select label="Goes to" value={form.upTo} disabled={locked} options={CHAIN_OPTIONS} onChange={(e) => setForm((f) => ({ ...f, upTo: e.target.value }))} />
          </div>
          <div className={styles.bandLine}>
            <TextField label="Above it" value="No limit" readOnly disabled />
            <Select label="Goes to" value={form.above} disabled={locked} options={CHAIN_OPTIONS} onChange={(e) => setForm((f) => ({ ...f, above: e.target.value }))} />
          </div>
        </div>
        {others.length > 0 && (
          <ul className={styles.small} style={{ margin: 0, paddingLeft: 'var(--space-16)' }}>
            {others.map((o) => (
              <li key={o.action}>{o.fixedRoute ? `${o.label}: Reporting head. This route is fixed.` : `${o.label}: Principal.`}</li>
            ))}
          </ul>
        )}
        <div className={styles.panelButtons}>
          <Button variant="secondary" disabled={!dirty || isLoading} onClick={() => { setForm(initial); setError(undefined); setFormError(null); }}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={locked || !dirty} title={locked ? (reason ?? undefined) : undefined} onClick={() => void submit()}>
            Save leave rule
          </Button>
        </div>
      </div>
    </Card>
  );
}
