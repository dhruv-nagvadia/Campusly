import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { MatrixDto, MatrixRowDto } from '@/api/dto/approvals';
import { useGetApprovalRulesQuery, useSaveApprovalRulesMutation } from '@/api/endpoints/approvals';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, IconButton, PageHeader, Select, TextField, useToast } from '@/components/ui';
import { APPROVER_LABELS, MAX_BANDS, WHOLE_RUPEES_ERROR, type ApproverRole } from '@/domain/approvals';
import { useDocumentTitle } from '@/lib/hooks';
import { serverFields } from '../../students/forms';
import { DelegationCard } from '../parts/DelegationCard';
import { LeaveRulesCard } from '../parts/LeaveRulesCard';
import styles from '../approvals.module.css';

interface BandForm {
  /** Rupees as typed; empty for the last band (no limit). */
  upTo: string;
  role: ApproverRole;
}
interface RowForm {
  bands: BandForm[];
  otpAbove: string;
}
type Form = Record<string, RowForm>;

const toRupees = (paise: number): string => String(Math.round(paise / 100));

function formOf(data: MatrixDto): Form {
  return Object.fromEntries(
    data.rows.map((r) => [r.action, { bands: r.bands.map((b) => ({ upTo: b.upTo === null ? '' : toRupees(b.upTo), role: b.role })), otpAbove: toRupees(r.otpAbove) }]),
  );
}

const wholeRupees = (v: string): boolean => /^\d{1,9}$/.test(v.trim());

const ROLE_OPTIONS = (Object.keys(APPROVER_LABELS) as ApproverRole[]).map((k) => ({ value: k, label: APPROVER_LABELS[k] }));

/** Flow 11, screen 5: who approves what by amount, and when a code is needed. Owner edits; others read. */
export function ApprovalRulesPage() {
  useDocumentTitle('Approval rules');
  const { data, isLoading, error, refetch } = useGetApprovalRulesQuery();
  return (
    <div className={styles.page}>
      <PageHeader title="Approval rules" subtitle="Set, for the whole Trust, who approves what by amount and when an OTP is needed." breadcrumb={[{ label: 'Trust' }, { label: 'Approval rules' }]} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <Rules key={JSON.stringify(data.rows)} data={{ ...data, rows: data.rows.filter((r) => r.unit !== 'days') }} />
            <LeaveRulesCard data={data} />
          </>
        )}
      </QueryState>
      <DelegationCard scope="trustee" />
    </div>
  );
}

function Rules({ data }: { data: MatrixDto }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveApprovalRulesMutation();
  const initial = useMemo(() => formOf(data), [data]);
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const locked = !data.can.edit;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const patch = (action: string, fn: (r: RowForm) => RowForm) => {
    setForm((f) => ({ ...f, [action]: fn(f[action] ?? { bands: [{ upTo: '', role: 'principal' }], otpAbove: '0' }) }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`${action}.`))));
  };

  const submit = async () => {
    setFormError(null);
    const next: Record<string, string> = {};
    for (const row of data.rows.filter((r) => !r.fixedRoute)) {
      const f = form[row.action];
      if (!f) continue;
      f.bands.forEach((b, i) => {
        if (i < f.bands.length - 1 && !wholeRupees(b.upTo)) next[`${row.action}.upTo.${i}`] = WHOLE_RUPEES_ERROR;
      });
      if (!wholeRupees(f.otpAbove)) next[`${row.action}.otpAbove`] = WHOLE_RUPEES_ERROR;
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    try {
      await save({
        rows: data.rows
          .filter((r) => !r.fixedRoute)
          .map((r) => {
            const f = form[r.action] as RowForm;
            return {
              action: r.action,
              otpAbove: Number(f.otpAbove) * 100,
              bands: f.bands.map((b, i) => ({ upTo: i === f.bands.length - 1 ? null : Number(b.upTo) * 100, role: b.role })),
            };
          }),
      }).unwrap();
      toast('Approval rules saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) setErrors(fields);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {locked && data.reason && <Alert tone="info">{data.reason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      <div className={styles.stack}>
        {data.rows.map((row) => (
          <RuleCard key={row.action} row={row} form={form[row.action]} errors={errors} locked={locked} onChange={(fn) => patch(row.action, fn)} />
        ))}
      </div>
      <Alert tone="info">
        A request raised by the Principal for a Principal-level band goes to a Trustee instead. An amount equal to a band limit belongs to the lower band. A band change applies to new requests only; pending requests keep the approver they were sent to.
      </Alert>
      <p className={styles.muted}>Trustee approvers: {data.trusteeApprovers.length > 0 ? data.trusteeApprovers.join(', ') : 'none yet'}</p>
      <div className={styles.stickyFooter}>
        <Button variant="secondary" disabled={!dirty || isLoading} onClick={() => { setForm(initial); setErrors({}); setFormError(null); }}>
          Cancel
        </Button>
        <Button loading={isLoading} disabled={locked || !dirty} title={locked ? (data.reason ?? undefined) : undefined} onClick={() => void submit()}>
          Save rules
        </Button>
      </div>
    </div>
  );
}

function RuleCard({ row, form, errors, locked, onChange }: { row: MatrixRowDto; form: RowForm | undefined; errors: Record<string, string>; locked: boolean; onChange: (fn: (r: RowForm) => RowForm) => void }) {
  if (!form) return null;
  const fixed = row.fixedRoute;
  const err = (k: string): string | undefined => errors[`${row.action}.${k}`];
  const one = form.bands.length === 1;
  return (
    <Card>
      <div className={styles.stack}>
        <div className={styles.inline}>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-lg)' }}>{row.label}</h2>
          {!row.live && <Badge tone="neutral">Used when fee collection is live</Badge>}
        </div>
        {fixed ? (
          <p className={styles.muted}>Principal, then Trustee. This route is fixed. OTP above ₹ {toRupees(row.otpAbove)} (the Principal's review never needs a code).</p>
        ) : (
          <div className={styles.bandStack}>
            {form.bands.map((b, i) => {
              const last = i === form.bands.length - 1;
              return (
                <div key={i} className={styles.bandLine}>
                  {last ? (
                    <TextField label={one ? 'Amount' : 'Above it'} value={one ? 'Any amount' : 'No limit'} readOnly disabled />
                  ) : (
                    <TextField
                      label={i === 0 ? 'Up to this amount (₹)' : `Up to (₹), band ${i + 1}`}
                      type="text"
                      inputMode="numeric"
                      value={b.upTo}
                      disabled={locked}
                      error={err(`upTo.${i}`)}
                      onChange={(e) => onChange((r) => ({ ...r, bands: r.bands.map((x, n) => (n === i ? { ...x, upTo: e.target.value.replace(/[^\d]/g, '') } : x)) }))}
                    />
                  )}
                  <Select label="Approver" value={b.role} disabled={locked} options={ROLE_OPTIONS} onChange={(e) => onChange((r) => ({ ...r, bands: r.bands.map((x, n) => (n === i ? { ...x, role: e.target.value as ApproverRole } : x)) }))} />
                  {form.bands.length > 1 && last && (
                    <IconButton label="Remove last band" icon={<Trash2 size={18} />} disabled={locked} onClick={() => onChange((r) => ({ ...r, bands: r.bands.slice(0, -1) }))} />
                  )}
                </div>
              );
            })}
            {form.bands.length < MAX_BANDS && (
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  iconLeft={<Plus size={16} aria-hidden="true" />}
                  disabled={locked}
                  onClick={() => onChange((r) => ({ ...r, bands: [...r.bands.slice(0, -1), { upTo: '', role: 'principal' }, { upTo: '', role: r.bands[r.bands.length - 1]?.role ?? 'trustee' }] }))}
                >
                  Add band
                </Button>
              </div>
            )}
            <TextField
              label="OTP above (₹)"
              inputMode="numeric"
              value={form.otpAbove}
              disabled={locked}
              error={err('otpAbove')}
              helper="0 means a code is always needed"
              onChange={(e) => onChange((r) => ({ ...r, otpAbove: e.target.value.replace(/[^\d]/g, '') }))}
            />
          </div>
        )}
      </div>
    </Card>
  );
}
