import { Check } from 'lucide-react';
import type { CatalogDto, QuoteDto } from '@/api/dto/billing';
import { Alert, Button, Checkbox, TextField } from '@/components/ui';
import { pickSlab } from '@/domain/billing';
import { formatINR } from '@/lib/format';
import { studentsError, type OrderState } from '../orderState';
import styles from '../billing.module.css';

interface OrderEditorProps {
  catalog: CatalogDto;
  value: OrderState;
  onChange: (next: OrderState) => void;
  /** Latest price, used to show whether the coupon was accepted. */
  quote?: QuoteDto;
  /** Show the students error even before the person has typed (after a failed Next). */
  showErrors?: boolean;
}

const QUANTITY_LABEL: Record<string, string> = { per_pack: 'Packs', per_bus_month: 'Buses' };

/**
 * The plan of one school: students, slab, add-ons and coupon. Every price, perk and limit is read from the
 * catalogue, so a console change shows here without a code change. Used in New school and when paying.
 */
export function OrderEditor({ catalog, value, onChange, quote, showErrors }: OrderEditorProps) {
  const set = (patch: Partial<OrderState>) => onChange({ ...value, ...patch });
  const error = value.students === '' && !showErrors ? undefined : studentsError(value.students);
  const students = error || value.students === '' ? null : Number(value.students);
  const largest = Math.max(0, ...catalog.plans.map((p) => p.maxStudents ?? 0));
  const addOns = catalog.addOns.filter((a) => a.scope === 'school');

  const onStudents = (text: string) => {
    const n = Number(text);
    const fit = text.trim() !== '' && Number.isInteger(n) && n > 0 ? pickSlab(catalog.plans, n) : undefined;
    set({ students: text, ...(fit ? { planKey: fit.key } : {}) });
  };

  const couponMessage = quote?.couponError?.message;

  return (
    <div className={styles.stack}>
      <TextField
        label="How many students will this school have?"
        inputMode="numeric"
        autoComplete="off"
        value={value.students}
        onChange={(e) => onStudents(e.target.value.replace(/[^0-9]/g, ''))}
        error={error}
        helper="Your best estimate. The plan covers up to the number shown on it, with a little room to grow."
      />

      <fieldset className={styles.plans}>
        <legend className="sr-only">Plan</legend>
        {catalog.plans.map((p) => {
          const tooSmall = students !== null && p.maxStudents !== null && students > p.maxStudents;
          const notNeeded = students !== null && p.maxStudents === null && students <= largest;
          const disabled = tooSmall || notNeeded;
          return (
            <label key={p.key} className={styles.plan}>
              <input
                type="radio"
                name="plan"
                className={styles.radio}
                value={p.key}
                checked={value.planKey === p.key}
                disabled={disabled}
                onChange={() => set({ planKey: p.key })}
              />
              <span className={styles.planName}>{p.name}</span>
              <span className={styles.planPrice}>{p.price === null ? 'Priced for you' : formatINR(p.price)}</span>
              <span className={styles.small}>{p.price === null ? 'Set with you after you tell us about the school' : 'per school, per year, plus GST'}</span>
              {p.perks.map((perk) => (
                <span key={perk.key} className={styles.perk}>
                  <Check size={14} aria-hidden="true" />
                  {perk.quantity.toLocaleString('en-IN')} {perk.label.toLowerCase()} included
                </span>
              ))}
              {tooSmall && <span className={styles.small}>Too small for {students?.toLocaleString('en-IN')} students</span>}
              {notNeeded && <span className={styles.small}>For more than {largest.toLocaleString('en-IN')} students</span>}
            </label>
          );
        })}
      </fieldset>
      <p className={styles.small}>Every plan has every feature. Plans differ only by the number of students.</p>

      {addOns.length > 0 && (
        <fieldset className={styles.bare}>
          <legend className={styles.planName}>Add-ons</legend>
          {addOns.map((a) => {
            const quantity = value.addOns[a.key] ?? 0;
            const asksQuantity = a.unit in QUANTITY_LABEL;
            return (
              <div key={a.key} className={styles.addOn}>
                <Checkbox
                  checked={quantity > 0}
                  onChange={(e) => set({ addOns: { ...value.addOns, [a.key]: e.target.checked ? 1 : 0 } })}
                  label={
                    <>
                      <strong>{a.name}</strong>, {formatINR(a.price)} {a.unitLabel}
                    </>
                  }
                  helper={a.description}
                />
                {asksQuantity && quantity > 0 && (
                  <TextField
                    className={styles.addOnQty}
                    label={QUANTITY_LABEL[a.unit] ?? 'Quantity'}
                    inputMode="numeric"
                    autoComplete="off"
                    value={String(quantity)}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/[^0-9]/g, ''));
                      set({ addOns: { ...value.addOns, [a.key]: Math.min(Math.max(n, 1), 500) } });
                    }}
                  />
                )}
              </div>
            );
          })}
        </fieldset>
      )}

      <div className={styles.stack}>
        <div className={styles.couponRow}>
          <TextField
            label="Coupon code (optional)"
            autoComplete="off"
            autoCapitalize="characters"
            value={value.couponInput}
            onChange={(e) => set({ couponInput: e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 20) })}
            error={couponMessage}
          />
          {value.couponCode ? (
            <Button variant="secondary" onClick={() => set({ couponCode: '', couponInput: '' })}>
              Remove
            </Button>
          ) : (
            <Button variant="secondary" disabled={value.couponInput.trim() === ''} onClick={() => set({ couponCode: value.couponInput.trim().toUpperCase() })}>
              Apply
            </Button>
          )}
        </div>
        {quote?.coupon && <Alert tone="success">{quote.coupon.description} applied.</Alert>}
      </div>
    </div>
  );
}
