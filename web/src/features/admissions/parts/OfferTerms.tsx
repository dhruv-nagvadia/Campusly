import { OFFER_LANGUAGES, OFFER_DAYS_MAX, OFFER_DAYS_MIN, type OfferLanguage } from '@/domain/admissions';
import { TextField } from '@/components/ui';
import { cn } from '@/lib/cn';
import { offerTermsSchema } from '@/lib/validationAdmissions';
import type { OfferTermsInput } from '@/api/dto/admissions';
import { zodErrors, type FormErrors } from '../../students/forms';
import { offerLetter, type LetterFacts } from './offerLetter';
import styles from '../admissions.module.css';

export interface OfferTermsForm {
  days: string;
  amount: string;
  language: OfferLanguage;
}

export const termsFormOf = (t: { days: number; amount: number; language: OfferLanguage }): OfferTermsForm => ({ days: String(t.days), amount: String(t.amount), language: t.language });

/** Checks the typed offer terms with the shared schema; the messages are the same as the server's. */
export function parseTerms(f: OfferTermsForm, rte: boolean): { terms: OfferTermsInput | null; errors: FormErrors } {
  const parsed = offerTermsSchema.safeParse({ days: f.days.trim() === '' ? Number.NaN : Number(f.days), amount: rte ? 0 : f.amount.trim() === '' ? Number.NaN : Number(f.amount), language: f.language });
  if (parsed.success) return { terms: parsed.data, errors: {} };
  const e = zodErrors(parsed.error.issues);
  return { terms: null, errors: Object.fromEntries(Object.entries(e).map(([k, v]) => [`offer.${k}`, v])) };
}

interface Props {
  value: OfferTermsForm;
  onChange: (next: OfferTermsForm) => void;
  errors: FormErrors;
  rte: boolean;
  disabled?: boolean;
  /** Set when the fee structure decides the amount (Flow 11): the field is shown disabled with this line. */
  amountFrom?: string | undefined;
}

/** Language, validity in days and the amount of the offer. RTE children pay nothing, so the amount is fixed with the reason. */
export function OfferTermsFields({ value, onChange, errors, rte, disabled, amountFrom }: Props) {
  return (
    <div className={styles.stack}>
      <div className={styles.choice} role="radiogroup" aria-label="Language of the letter">
        <span className={styles.small}>Language of the letter</span>
        <div className={styles.segment}>
          {OFFER_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={value.language === l}
              className={cn(styles.segmentButton, value.language === l && styles.segmentOn)}
              onClick={() => onChange({ ...value, language: l })}
              disabled={disabled}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.pair}>
        <TextField
          label="Valid for (days)"
          required
          type="number"
          inputMode="numeric"
          min={OFFER_DAYS_MIN}
          max={OFFER_DAYS_MAX}
          value={value.days}
          onChange={(e) => onChange({ ...value, days: e.target.value })}
          error={errors['offer.days']}
          helper={`${OFFER_DAYS_MIN} to ${OFFER_DAYS_MAX} days`}
          disabled={disabled}
        />
        <TextField
          label="Amount to pay (Rs)"
          required={!rte}
          type="number"
          inputMode="numeric"
          min={0}
          value={rte ? '0' : value.amount}
          onChange={(e) => onChange({ ...value, amount: e.target.value })}
          error={errors['offer.amount']}
          helper={rte ? 'No fee for an RTE child' : (amountFrom ?? 'The advance the parent pays to keep the seat')}
          disabled={disabled || rte || !!amountFrom}
        />
      </div>
    </div>
  );
}

/** The letter as the parent will read it. */
export function OfferLetterPreview({ language, facts }: { language: OfferLanguage; facts: LetterFacts }) {
  const letter = offerLetter(language, facts);
  return (
    <div className={styles.letter} lang={language === 'Gujarati' ? 'gu' : 'en'} aria-label="Offer letter preview">
      <p className={styles.small}>{facts.school}</p>
      <h3 className={styles.letterTitle}>{letter.title}</h3>
      <p className={styles.letterLine}>{letter.greeting}</p>
      {letter.lines.map((l) => (
        <p key={l} className={styles.letterLine}>
          {l}
        </p>
      ))}
      <p className={styles.letterLine}>
        {letter.linkLabel}: <span className={styles.letterLink}>{letter.link}</span>
      </p>
      <p className={styles.small}>{letter.terms}</p>
    </div>
  );
}
