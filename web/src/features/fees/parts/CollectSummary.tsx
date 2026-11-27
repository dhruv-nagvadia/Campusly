import { Banknote, Building2, CreditCard, IndianRupee, Landmark, Smartphone, type LucideIcon } from 'lucide-react';
import type { FormEvent } from 'react';
import { Alert, Button, Card, Skeleton, TextField } from '@/components/ui';
import { PAY_MODES, REMARK_MAX, type PayMode } from '@/domain/collection';
import { formatDateTime, formatPaise } from '@/lib/format';
import type { FormErrors } from '../../students/forms';
import { collectLabel, parsePay, type MoneyForm, type Totals } from '../collectModel';
import styles from '../fees.module.css';
import collect from '../collect.module.css';

const REFERENCE_HELP: Record<PayMode, string> = {
  Cash: '',
  UPI: 'UPI id like name@bank, or the transaction id.',
  Card: 'Last 4 digits of the card, then the approval code if there is one. Never the full number.',
  Cheque: '',
  'Bank transfer': 'Bank reference or UTR number.',
};

const MODE_ICONS: Record<PayMode, LucideIcon> = {
  Cash: Banknote,
  UPI: Smartphone,
  Card: CreditCard,
  Cheque: Landmark,
  'Bank transfer': Building2,
};

interface Props {
  form: MoneyForm;
  errors: FormErrors;
  totals: Totals;
  family: boolean;
  notice: { tone: 'danger' | 'warning'; text: string } | null;
  preview: { text: string | null; error: string | null; loading: boolean };
  now: number;
  cashier: string;
  submitting: boolean;
  onChange: (patch: Partial<MoneyForm>) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

/** Collect fees, step 3: mode, reference, remark, the totals, the receipts that will be made and the Collect button. */
export function CollectSummary({ form, errors, totals, family, notice, preview, now, cashier, submitting, onChange, onSubmit, onCancel }: Props) {
  const none = totals.count === 0;
  const paidFromCredit = !none && totals.received === 0;
  const takesMoney = !paidFromCredit;
  const tendered = parsePay(form.tendered);
  const change = form.mode === 'Cash' && tendered !== null && tendered >= totals.received ? tendered - totals.received : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <Card icon={IndianRupee} tone="success" title="Take the money" id="collect-summary">
      <form className={styles.stack} onSubmit={submit} noValidate>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

        {takesMoney && (
          <>
            <fieldset className={collect.modes} aria-describedby={errors.mode ? 'collect-mode-error' : undefined}>
              <legend className={collect.modesLegend}>Payment mode</legend>
              <div className={collect.modeGrid}>
                {PAY_MODES.map((m) => {
                  const Icon = MODE_ICONS[m];
                  const on = form.mode === m;
                  return (
                    <label key={m} className={`${collect.mode} ${on ? collect.modeOn : ''}`}>
                      <input type="radio" name="collect-mode" id={on ? 'collect-mode' : undefined} className={collect.modeInput} value={m} checked={on} onChange={() => onChange({ mode: m, reference: '', tendered: '' })} />
                      <Icon size={18} aria-hidden="true" />
                      <span>{m}</span>
                    </label>
                  );
                })}
              </div>
              {errors.mode && (
                <p id="collect-mode-error" className={collect.modeError}>
                  {errors.mode}
                </p>
              )}
            </fieldset>
            {form.mode === 'Cheque' ? (
              <div className={collect.chequeFields}>
                <TextField label="Cheque number" required inputMode="numeric" autoComplete="off" maxLength={6} value={form.chequeNumber} onChange={(e) => onChange({ chequeNumber: e.target.value.replace(/\D/g, '') })} error={errors.chequeNumber} helper="6 digits" />
                <TextField label="Bank" required autoComplete="off" maxLength={60} value={form.bank} onChange={(e) => onChange({ bank: e.target.value })} error={errors.bank} />
                <TextField label="Cheque date" required type="date" value={form.chequeDate} onChange={(e) => onChange({ chequeDate: e.target.value })} error={errors.chequeDate} helper="Not in the future and not older than 3 months." />
              </div>
            ) : (
              form.mode !== 'Cash' && (
                <TextField label="Reference" required autoComplete="off" maxLength={60} value={form.reference} onChange={(e) => onChange({ reference: e.target.value })} error={errors.reference} helper={REFERENCE_HELP[form.mode]} />
              )
            )}
          </>
        )}
        {paidFromCredit && <Alert tone="info">Paid from credit. No money is taken, so no mode or reference is needed.</Alert>}

        <TextField
          label="Remark"
          autoComplete="off"
          maxLength={REMARK_MAX}
          value={form.remark}
          onChange={(e) => onChange({ remark: e.target.value })}
          error={errors.remark}
          helper={`Optional. ${form.remark.length} of ${REMARK_MAX} characters.`}
        />

        <dl className={`${collect.rows} ${collect.calc}`} aria-label="Payment summary">
          <div className={collect.row}>
            <dt>Lines</dt>
            <dd>{totals.count}</dd>
          </div>
          {family &&
            totals.perChild.map((c) => (
              <div key={c.id} className={collect.row}>
                <dt>{c.name}</dt>
                <dd>{formatPaise(c.total)}</dd>
              </div>
            ))}
          <div className={`${collect.row} ${collect.rowTotal}`}>
            <dt>Total to collect</dt>
            <dd>{formatPaise(totals.total)}</dd>
          </div>
          {totals.credit > 0 && (
            <>
              <div className={collect.row}>
                <dt>Credit used</dt>
                <dd>{`- ${formatPaise(totals.credit)}`}</dd>
              </div>
              <div className={collect.row}>
                <dt>To receive now</dt>
                <dd>{formatPaise(totals.received)}</dd>
              </div>
            </>
          )}
          {form.mode === 'Cash' && takesMoney && !none && (
            <div className={collect.row}>
              <dt>Change to return</dt>
              <dd>{change === null ? '-' : formatPaise(change)}</dd>
            </div>
          )}
          <div className={collect.row}>
            <dt>Balance after</dt>
            <dd>{formatPaise(totals.after)}</dd>
          </div>
        </dl>

        {form.mode === 'Cash' && takesMoney && !none && (
          <TextField
            label="Amount tendered"
            prefixNode="₹"
            inputMode="numeric"
            autoComplete="off"
            value={form.tendered}
            onChange={(e) => onChange({ tendered: e.target.value.replace(/[^\d]/g, '') })}
            error={errors.tendered}
            helper="Optional. The cash the parent hands over; the change is worked out above."
          />
        )}

        <div aria-live="polite">
          {preview.loading && !preview.text && <Skeleton lines={1} />}
          {preview.text && <p className={collect.previewText}>{preview.text}</p>}
          {preview.text && <p className={styles.small}>The numbers shown are the next ones. They are final when you collect.</p>}
          {preview.error && <Alert tone="warning">{preview.error}</Alert>}
        </div>

        {none && <p className={styles.small}>Tick at least one line to collect.</p>}
        <div className={collect.payButtons}>
          <Button type="submit" size="lg" fullWidth loading={submitting} disabled={none}>
            {collectLabel(totals)}
          </Button>
          <Button variant="ghost" fullWidth onClick={onCancel} disabled={submitting || none}>
            Cancel
          </Button>
        </div>
        <p className={collect.stamp}>{`Receipt dated ${formatDateTime(now)} · Cashier ${cashier}. Both are set by the system.`}</p>
      </form>
    </Card>
  );
}
