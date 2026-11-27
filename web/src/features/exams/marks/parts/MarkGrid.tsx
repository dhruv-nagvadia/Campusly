import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { Fragment, useId, useImperativeHandle, useRef, type ClipboardEvent, type KeyboardEvent, type Ref } from 'react';
import type { MarkSheetDto } from '@/api/dto/marks';
import { Badge } from '@/components/ui';
import { MARK_VALUE_MAX_CHARS, MARKS_TEXTS } from '@/domain/marks';
import { cn } from '@/lib/cn';
import { shortDate } from '../marksGridUi';
import { editableKeys, type GridModel, type GridRow } from './markGridModel';
import styles from '../markGrid.module.css';

export interface MarkGridHandle {
  /** Moves the focus to the cell with this key (the first empty or wrong cell after a refused save). */
  focus: (key: string) => void;
}

export interface MarkGridProps {
  sheet: MarkSheetDto;
  model: GridModel;
  /** The person may type (the owner, or the exam cell on behalf) and nothing has locked the grid. */
  editable: boolean;
  /** Cells the person has left, and every wrong cell once Save or Submit was pressed. */
  touched: ReadonlySet<string>;
  showAllErrors: boolean;
  /** Messages from the server by cell key (`INVALID_VALUE`). */
  serverErrors: Record<string, string>;
  /** Quiet notes by cell key ("35.3 was rounded to 35.5."). */
  notes: Record<string, string>;
  onChange: (key: string, text: string) => void;
  onBlurCell: (key: string) => void;
  onFocusCell: (key: string) => void;
  /** Text copied from a spreadsheet, pasted into the cell with this key. */
  onPaste: (key: string, text: string) => void;
  handleRef?: Ref<MarkGridHandle>;
}

/** A mark or a total without trailing zeros: 63, 63.5, 12.25. */
export const num = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));

function cellName(row: GridRow, componentName: string, max: number, editable: boolean): string {
  const roll = row.student.roll !== null ? `, roll ${row.student.roll}` : '';
  const state = row.student.left ? `, ${MARKS_TEXTS.leftOn(shortDate(row.student.left.on))}, cannot be edited` : !editable ? ', read only' : '';
  return `${row.student.name}${roll}, ${componentName}, out of ${max}${state}`;
}

function TotalCell({ row, sheet }: { row: GridRow; sheet: MarkSheetDto }) {
  const t = row.total;
  if (t.leftOut) return <span className={styles.totalMain}>{MARKS_TEXTS.allLeftOut}</span>;
  if (t.marks === null || sheet.valuesHidden) return <span className={styles.totalNone}>–</span>;
  return (
    <>
      <span className={styles.totalMain}>{`${num(t.marks)} of ${num(t.max)}`}</span>
      {t.percent !== null && <span className={styles.totalSmall}>{`${num(t.percent)}%`}</span>}
      {row.student.total.graceText && <span className={styles.totalSmall}>{row.student.total.graceText}</span>}
      {row.belowPass && (
        <span className={styles.below}>
          <AlertTriangle size={14} aria-hidden="true" />
          Below pass
        </span>
      )}
    </>
  );
}

/**
 * Screen b4: the grid of students by components. The first two columns stay in view while the marks scroll inside their own box (never the page). Enter and
 * the arrow keys move between cells (M8); a wrong cell shows its sentence under the row, never blocks the other cells; a column pasted from a spreadsheet fills
 * downward. The totals and the footer are the live figures of `buildGridModel`.
 */
export function MarkGrid({ sheet, model, editable, touched, showAllErrors, serverErrors, notes, onChange, onBlurCell, onFocusCell, onPaste, handleRef }: MarkGridProps) {
  const uid = useId();
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const layout = editableKeys(model.rows);
  const position = new Map<string, [number, number]>();
  layout.forEach((keys, r) => keys.forEach((k, c) => position.set(k, [r, c])));

  const focus = (key: string | undefined) => {
    const el = key ? inputs.current.get(key) : undefined;
    if (!el) return;
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    el.focus();
  };
  useImperativeHandle(handleRef, () => ({ focus: (key) => focus(key) }));

  const go = (key: string, dr: number, dc: number) => {
    const at = position.get(key);
    if (!at) return;
    const [r, c] = at;
    let nr = r + dr;
    let nc = c + dc;
    // Enter on the last student goes to the top of the next component, the way a column is typed.
    if (dc === 0 && nr >= layout.length) {
      nr = 0;
      nc = c + 1;
    }
    focus(layout[nr]?.[nc]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, key: string) => {
    const el = e.currentTarget;
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      go(key, 1, 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      go(key, -1, 0);
    } else if (e.key === 'ArrowRight' && el.selectionStart === el.value.length) {
      e.preventDefault();
      go(key, 0, 1);
    } else if (e.key === 'ArrowLeft' && el.selectionEnd === 0) {
      e.preventDefault();
      go(key, 0, -1);
    }
  };

  const paste = (e: ClipboardEvent<HTMLInputElement>, key: string) => {
    const text = e.clipboardData.getData('text');
    if (!/[\n\t]/.test(text.trim())) return;
    e.preventDefault();
    onPaste(key, text);
  };

  const showFooter = !sheet.valuesHidden && sheet.footer !== null && model.students > 0;
  const columnCount = sheet.components.length + 3;

  return (
    <div className={styles.wrap}>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <caption className="sr-only">{`Marks of ${sheet.divisionLabel} ${sheet.subjectName}. Use the arrow keys to move between cells.`}</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(styles.th, styles.colRoll)}>
                Roll
              </th>
              <th scope="col" className={cn(styles.th, styles.colName)}>
                Student
              </th>
              {sheet.components.map((c) => (
                <th key={c.id} scope="col" className={cn(styles.th, styles.colMark)}>
                  <span className={styles.compName}>{c.name}</span>
                  <span className={styles.compMax}>{`out of ${num(c.max)}`}</span>
                </th>
              ))}
              <th scope="col" className={cn(styles.th, styles.colTotal)}>
                Total
                <span className={styles.compMax}>{`out of ${num(sheet.sheetMax)}`}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {model.rows.map((row, ri) => {
              const s = row.student;
              const messages = row.cells.flatMap((cell, ci) => {
                const compName = sheet.components[ci]?.name ?? '';
                const out: { id: string; tone: 'error' | 'note'; text: string }[] = [];
                const err = serverErrors[cell.key] ?? (touched.has(cell.key) || showAllErrors ? cell.error : null);
                if (err) out.push({ id: `${uid}-${ri}-${ci}`, tone: 'error', text: sheet.components.length > 1 ? `${compName}: ${err}` : err });
                else if (notes[cell.key]) out.push({ id: `${uid}-${ri}-${ci}`, tone: 'note', text: sheet.components.length > 1 ? `${compName}: ${notes[cell.key]}` : (notes[cell.key] ?? '') });
                return out;
              });
              const messageFor = (ci: number) => messages.find((m) => m.id === `${uid}-${ri}-${ci}`);
              return (
                <Fragment key={s.studentId}>
                  <tr className={cn(styles.row, !row.active && styles.rowLeft)}>
                    <td className={cn(styles.td, styles.colRoll, styles.roll)}>{s.roll ?? '–'}</td>
                    <th scope="row" className={cn(styles.td, styles.colName, styles.nameCell)}>
                      <span className={styles.name}>{s.name}</span>
                      <span className={styles.adm}>{s.admissionNo}</span>
                      {s.left && <Badge tone="neutral">{MARKS_TEXTS.leftOn(shortDate(s.left.on))}</Badge>}
                      {s.joinedOn && !s.left && <Badge tone="info">{MARKS_TEXTS.joinedOn(shortDate(s.joinedOn))}</Badge>}
                      {s.movedNote && <span className={styles.adm}>{s.movedNote}</span>}
                    </th>
                    {row.cells.map((cell, ci) => {
                      const comp = sheet.components[ci];
                      const msg = messageFor(ci);
                      const wrong = msg?.tone === 'error';
                      return (
                        <td key={cell.key} className={cn(styles.td, styles.colMark)}>
                          <input
                            ref={(el) => {
                              if (el) inputs.current.set(cell.key, el);
                              else inputs.current.delete(cell.key);
                            }}
                            className={cn(styles.input, wrong && styles.inputWrong, cell.changed && !wrong && styles.inputChanged, !row.active && styles.inputOff)}
                            type="text"
                            inputMode={sheet.halfMarks ? 'decimal' : 'numeric'}
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            maxLength={MARK_VALUE_MAX_CHARS}
                            value={cell.text}
                            readOnly={!editable}
                            disabled={!row.active}
                            aria-label={cellName(row, comp?.name ?? '', comp?.max ?? 0, editable)}
                            aria-invalid={wrong || undefined}
                            aria-describedby={msg ? msg.id : undefined}
                            onChange={(e) => onChange(cell.key, e.target.value.toUpperCase())}
                            onFocus={(e) => {
                              e.currentTarget.select();
                              onFocusCell(cell.key);
                            }}
                            onBlur={() => onBlurCell(cell.key)}
                            onKeyDown={(e) => onKeyDown(e, cell.key)}
                            onPaste={(e) => paste(e, cell.key)}
                          />
                          {s.cells[ci]?.corrected && <span className={styles.corrected}>{`Corrected, was ${s.cells[ci]?.originalValue == null ? 'empty' : s.cells[ci]?.originalValue}`}</span>}
                        </td>
                      );
                    })}
                    <td className={cn(styles.td, styles.colTotal, styles.total)}>
                      <TotalCell row={row} sheet={sheet} />
                    </td>
                  </tr>
                  {messages.length > 0 && (
                    <tr className={styles.msgRow}>
                      <td colSpan={columnCount} className={styles.msgCell}>
                        <ul className={styles.msgList}>
                          {messages.map((m) => (
                            <li key={m.id} id={m.id} className={cn(styles.msg, m.tone === 'error' ? styles.msgError : styles.msgNote)}>
                              {m.tone === 'error' ? <AlertCircle size={14} aria-hidden="true" /> : <Info size={14} aria-hidden="true" />}
                              <span>{`${s.name}. ${m.text}`}</span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          {showFooter && (
            <tfoot>
              <tr className={styles.footRow}>
                <th scope="row" colSpan={2} className={cn(styles.td, styles.footHead)}>
                  Average
                </th>
                {sheet.components.map((c, i) => (
                  <td key={c.id} className={cn(styles.td, styles.footCell)}>
                    {model.footer.columns[i]?.average != null ? num(model.footer.columns[i]?.average ?? 0) : '–'}
                  </td>
                ))}
                <td className={cn(styles.td, styles.footCell)}>{model.footer.average !== null ? num(model.footer.average) : '–'}</td>
              </tr>
              <tr className={styles.footRow}>
                <th scope="row" colSpan={2} className={cn(styles.td, styles.footHead)}>
                  Highest
                </th>
                {sheet.components.map((c, i) => (
                  <td key={c.id} className={cn(styles.td, styles.footCell)}>
                    {model.footer.columns[i]?.highest != null ? num(model.footer.columns[i]?.highest ?? 0) : '–'}
                  </td>
                ))}
                <td className={cn(styles.td, styles.footCell)}>{model.footer.highest !== null ? num(model.footer.highest) : '–'}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
