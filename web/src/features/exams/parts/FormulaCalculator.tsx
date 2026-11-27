import { useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FormulaCalcInputDto, FormulaCalcResultDto, FormulaDto } from '@/api/dto/exams';
import { useCalcTermFormulaMutation } from '@/api/endpoints/exams';
import { Alert, Button, Card, Select, TextField } from '@/components/ui';
import { MARK_CODE_LABELS, MARK_CODES, type MarkCode } from '@/domain/exams';
import { decimalOnly } from '../examsUi';
import { formulaProblems, linesInput, totalOf, type FormulaDraft } from './formulaDraft';
import styles from '../formula.module.css';
import page from '../exams.module.css';

interface Props {
  schoolId: string;
  yearId: string;
  formula: FormulaDto;
  draft: FormulaDraft;
  disabledReason: string | null;
}

interface Entry {
  marks: string;
  code: MarkCode | '';
}

const marksNum = (t: string): number | null => (/^\d+(\.\d{1,2})?$/.test(t.trim()) ? Number(t.trim()) : null);

/** a5: the calculator. A sample student on the unsaved formula; the answer comes from the same function the results use. */
export function FormulaCalculator({ schoolId, yearId, formula, draft, disabledReason }: Props) {
  const [calc, { isLoading }] = useCalcTermFormulaMutation();
  const [sample, setSample] = useState<Record<string, Entry>>({});
  const [result, setResult] = useState<FormulaCalcResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);
  const entry = (lineId: string, i: number): Entry => sample[`${lineId}:${i}`] ?? { marks: '', code: '' };
  const setEntry = (lineId: string, i: number, e: Entry) => setSample((s) => ({ ...s, [`${lineId}:${i}`]: e }));

  const numbersOk = Object.keys(formulaProblems(draft, formula.limits, false)).length === 0 && draft.lines.length > 0;
  const marksProblems = useMemo(() => {
    const out: Record<string, string> = {};
    draft.lines.forEach((l) =>
      l.tests.forEach((t, i) => {
        const e = sample[`${l.id}:${i}`];
        if (e && e.marks.trim() !== '') {
          const m = marksNum(e.marks);
          if (m === null || m < 0 || m > t.max) out[`${l.id}:${i}`] = `Enter 0 to ${t.max}.`;
        }
      }),
    );
    return out;
  }, [draft.lines, sample]);
  const anyEntry = Object.values(sample).some((e) => e.marks.trim() !== '' || e.code !== '');

  const body: FormulaCalcInputDto | null = useMemo(() => {
    if (!numbersOk || !anyEntry || Object.keys(marksProblems).length > 0 || !Number.isFinite(totalOf(draft))) return null;
    return {
      yearId,
      groupId: formula.groupId,
      kind: formula.kind,
      termId: formula.termId,
      termTotal: totalOf(draft),
      roundTo: draft.roundTo,
      lines: linesInput(draft),
      sample: draft.lines.map((l, lineIndex) => ({
        lineIndex,
        tests: l.tests.map((t, i) => {
          const e = sample[`${l.id}:${i}`] ?? { marks: '', code: '' };
          return { label: t.label, marks: e.code ? null : marksNum(e.marks), max: t.max, code: e.code || null };
        }),
      })),
      schemeId: formula.scheme?.id ?? null,
    };
  }, [numbersOk, anyEntry, marksProblems, draft, sample, yearId, formula]);
  const bodyKey = JSON.stringify(body);

  useEffect(() => {
    if (!body) {
      setResult(null);
      return;
    }
    const mine = ++latest.current;
    const t = setTimeout(async () => {
      try {
        const res = await calc({ schoolId, body }).unwrap();
        if (mine === latest.current) {
          setResult(res);
          setError(null);
        }
      } catch (e) {
        if (mine === latest.current) setError(errorMessage(e));
      }
    }, 400);
    return () => clearTimeout(t);
    // The key stands for the body: the effect runs when the answer would change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodyKey, tick]);

  return (
    <Card
      title="Calculator"
      actions={
        <Button size="sm" variant="secondary" loading={isLoading} disabled={!body || !!disabledReason} onClick={() => setTick((n) => n + 1)}>
          Calculate
        </Button>
      }
    >
      <div className={page.stack}>
        <p className={page.small}>Try a sample student on the formula as it is now. Nothing is saved. Absent counts zero. Medical leave and Exempt are left out of the total.</p>
        {disabledReason && <Alert tone="info">{disabledReason}</Alert>}
        {draft.lines.length === 0 && <p className={page.muted}>Add a line to the formula to try it.</p>}
        {draft.lines.length > 0 && !numbersOk && <p className={page.muted}>Fix the numbers in the formula to try it.</p>}
        {draft.lines.map((l) => (
          <fieldset key={l.id} className={page.group} disabled={!!disabledReason}>
            <legend className={page.legend}>{l.sourceText}</legend>
            {l.tests.map((t, i) => {
              const e = entry(l.id, i);
              return (
                <div key={i} className={styles.calcRow}>
                  <span className={styles.calcLabel}>{`${t.label} (out of ${t.max})`}</span>
                  <TextField
                    label="Marks"
                    aria-label={`Marks, ${t.label}`}
                    inputMode="decimal"
                    autoComplete="off"
                    value={e.marks}
                    disabled={e.code !== ''}
                    onChange={(ev) => setEntry(l.id, i, { marks: decimalOnly(ev.target.value), code: '' })}
                    error={marksProblems[`${l.id}:${i}`]}
                  />
                  <Select
                    label="Code"
                    aria-label={`Code, ${t.label}`}
                    value={e.code}
                    onChange={(ev) => setEntry(l.id, i, { marks: '', code: ev.target.value as MarkCode | '' })}
                    options={[{ value: '', label: 'None' }, ...MARK_CODES.map((c) => ({ value: c, label: MARK_CODE_LABELS[c] }))]}
                  />
                </div>
              );
            })}
          </fieldset>
        ))}
        {error && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" onClick={() => setTick((n) => n + 1)}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        )}
        {draft.lines.length > 0 && numbersOk && !anyEntry && <p className={page.muted}>Enter marks or choose a code to see the answer.</p>}
        {result && (
          <div className={styles.answer} role="status">
            <ul className={page.list}>
              {result.lines.map((l) => (
                <li key={l.lineIndex} className={page.listItem}>
                  <strong>{draft.lines[l.lineIndex]?.sourceText}</strong>
                  {`: ${l.text}`}
                  {l.leftOut.length > 0 && <span className={page.small}>{` Left out: ${l.leftOut.join(', ')}.`}</span>}
                </li>
              ))}
            </ul>
            {result.percent === null ? (
              <p className={styles.answerBig}>All lines left out. There is no percent.</p>
            ) : (
              <>
                <p className={styles.answerBig}>{`Term total ${result.totalText}`}</p>
                <p className={page.muted}>{`Percent ${result.percent}`}</p>
                {result.grade ? <p className={page.muted}>{`Grade ${result.grade.label}${result.grade.point !== null ? ` (point ${result.grade.point})` : ''}`}</p> : <p className={page.small}>{formula.scheme ? 'No band covers this percent.' : 'No grading scale for this group yet, so no grade is shown.'}</p>}
              </>
            )}
            {result.note && <p className={result.belowPass ? page.danger : page.small}>{result.note}</p>}
            {result.problems.length > 0 && (
              <ul className={page.list}>
                {result.problems.map((p) => (
                  <li key={`${p.code}-${p.message}`} className={page.danger}>
                    {p.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
