import { Plus, Trash2 } from 'lucide-react';
import { Badge, Button, IconButton, TextField } from '@/components/ui';
import { bandBelowPass, bandsCountText, hasRanges } from '@/domain/examGrading';
import { GRADING_BAND_COUNTS, type GradingType } from '@/domain/exams';
import { decimalOnly, digitsOnly } from '../examsUi';
import { bandsOf, passMarkOf, type BandDraft, type ScaleDraft } from './gradingDraft';
import styles from '../grading.module.css';
import page from '../exams.module.css';

interface Props {
  draft: ScaleDraft;
  errors: Record<string, string>;
  disabled: boolean;
  labelMax: number;
  descriptionMax: number;
  onChange: (bands: BandDraft[]) => void;
}

/** a4: the bands table (a row per grade, best grade first). The point scales have a fixed number of bands, so Add and Remove are off for them. */
export function BandsEditor({ draft, errors, disabled, labelMax, descriptionMax, onChange }: Props) {
  const type: GradingType = draft.type;
  const ranged = hasRanges(type);
  const count = GRADING_BAND_COUNTS[type];
  const fixed = count.min === count.max;
  const pass = passMarkOf(draft);
  const parsed = bandsOf(draft);
  const set = (i: number, patch: Partial<BandDraft>) => onChange(draft.bands.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const canAdd = !disabled && !fixed && draft.bands.length < count.max;
  const canRemove = !disabled && !fixed && draft.bands.length > count.min;

  if (type === 'percentage') return <p className={page.muted}>Marks and percent only. This scale has no grades.</p>;

  return (
    <div className={page.stack}>
      {errors.bands && (
        <p role="alert" className={page.danger}>
          {errors.bands}
        </p>
      )}
      {fixed && <p className={page.small}>{bandsCountText(type)}</p>}
      <ol className={styles.bands} aria-label="Bands">
        {draft.bands.map((b, i) => {
          const below = parsed[i] ? bandBelowPass(parsed[i], pass) : false;
          const name = b.label.trim() || `band ${i + 1}`;
          return (
            <li key={i} className={styles.band}>
              <TextField label="Grade" aria-label={`Grade of band ${i + 1}`} value={b.label} maxLength={labelMax} disabled={disabled} onChange={(e) => set(i, { label: e.target.value })} error={errors[`bands.${i}.label`]} />
              {ranged && (
                <>
                  <TextField label="From %" aria-label={`From percent, ${name}`} inputMode="numeric" autoComplete="off" value={b.from} disabled={disabled} onChange={(e) => set(i, { from: digitsOnly(e.target.value) })} error={errors[`bands.${i}.from`]} />
                  <TextField label="To %" aria-label={`To percent, ${name}`} inputMode="numeric" autoComplete="off" value={b.to} disabled={disabled} onChange={(e) => set(i, { to: digitsOnly(e.target.value) })} error={errors[`bands.${i}.to`]} />
                </>
              )}
              <TextField
                label="Grade point"
                aria-label={`Grade point, ${name}`}
                inputMode="decimal"
                autoComplete="off"
                value={b.point}
                disabled={disabled}
                onChange={(e) => set(i, { point: decimalOnly(e.target.value) })}
                error={errors[`bands.${i}.point`]}
                helper={type === 'cgpa' ? undefined : 'Optional.'}
              />
              <TextField
                label="Description"
                aria-label={`Description, ${name}`}
                className={!ranged ? styles.bandWide : undefined}
                value={b.description}
                maxLength={descriptionMax}
                disabled={disabled}
                onChange={(e) => set(i, { description: e.target.value })}
                error={errors[`bands.${i}.description`]}
              />
              <div className={styles.bandFoot}>
                {below ? <Badge tone="danger">Below pass</Badge> : <span />}
                {!fixed && <IconButton label={`Remove band ${name}`} icon={<Trash2 size={18} />} disabled={!canRemove} onClick={() => onChange(draft.bands.filter((_, j) => j !== i))} />}
              </div>
            </li>
          );
        })}
      </ol>
      {!fixed && (
        <div>
          <Button variant="secondary" size="sm" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={!canAdd} onClick={() => onChange([...draft.bands, { label: '', from: '', to: '', point: '', description: '' }])}>
            Add band
          </Button>
          <p className={page.small}>{bandsCountText(type)}</p>
        </div>
      )}
    </div>
  );
}
