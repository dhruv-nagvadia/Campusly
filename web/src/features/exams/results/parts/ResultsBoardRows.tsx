import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ResultsClassRowDto, ResultsDivisionRowDto, ResultsRowCanDto, ResultsRowReasonsDto } from '@/api/dto/results';
import { Button, ButtonLink, IconButton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { resultsApprovalsQuery, resultsTrackerPath } from '../resultsUi';
import { pct, stamp } from '../resultsFormat';
import { HeldChip, ResultStatusChip } from './ResultChips';
import page from '../../marks/marks.module.css';
import styles from '../resultsBoard.module.css';

/** What a button of a row does. The board opens the dialog or runs the call; the row only reports which. */
export interface RowHandlers {
  onPreview: (classId: string, divisionId: string | null) => void;
  onSend: (classId: string, divisionId: string | null) => void;
  onPublish: (classId: string, divisionId: string | null) => void;
  onSchedule: (classId: string, divisionId: string | null) => void;
  onCancel: (division: ResultsDivisionRowDto) => void;
  onWithdraw: (classId: string, divisionId: string) => void;
  onCorrections: (classId: string, divisionId: string) => void;
  onClassSheet: (division: ResultsDivisionRowDto) => void;
}

interface Model {
  classId: string;
  divisionId: string | null;
  /** "Class 7" or "7-B": what a button's accessible name says. */
  label: string;
  status: ResultsDivisionRowDto['status'] | ResultsClassRowDto['status'];
  can: ResultsRowCanDto;
  reasons: ResultsRowReasonsDto;
  /** The division whose publication the per-publication buttons act on: the division itself, or the only division of a class. */
  pub: ResultsDivisionRowDto | null;
  trackerDivisionId: string | null;
}

const classModel = (c: ResultsClassRowDto): Model => ({
  classId: c.classId,
  divisionId: null,
  label: c.label,
  status: c.status,
  can: c.can,
  reasons: c.reasons,
  pub: c.divisions.length === 1 ? (c.divisions[0] ?? null) : null,
  trackerDivisionId: c.divisions[0]?.divisionId ?? null,
});

const divisionModel = (d: ResultsDivisionRowDto): Model => ({
  classId: d.classId,
  divisionId: d.divisionId,
  label: d.label,
  status: d.status,
  can: d.can,
  reasons: d.reasons,
  pub: d,
  trackerDivisionId: d.divisionId,
});

interface ActionDef {
  key: string;
  label: string;
  aria: string;
  variant: 'primary' | 'secondary' | 'dangerSoft';
  disabled: boolean;
  reason: string | null;
  run: () => void;
}

/** The buttons of a row, built only from its `can` and `reasons`: a button with a reason and no permission stays, disabled, and its reason is written under the row. */
function actionsOf(m: Model, h: RowHandlers): { defs: ActionDef[]; reasons: string[] } {
  const defs: ActionDef[] = [];
  const reasons: string[] = [];
  const add = (key: string, label: string, aria: string, variant: ActionDef['variant'], on: boolean, reason: string | null, run: () => void) => {
    if (!on && !reason) return;
    defs.push({ key, label, aria, variant, disabled: !on, reason: on ? null : reason, run });
    if (!on && reason && !reasons.includes(reason)) reasons.push(reason);
  };
  const { can, reasons: why, pub, label } = m;
  const scheduled = pub !== null && pub.status === 'scheduled';
  add('preview', 'Preview', `Preview ${label}`, 'secondary', can.preview, why.preview, () => h.onPreview(m.classId, m.divisionId));
  add('send', 'Send for approval', `Send ${label} for approval`, 'secondary', can.send, why.send, () => h.onSend(m.classId, m.divisionId));
  add('publish', m.status === 'withdrawn' ? 'Publish again' : 'Publish', m.status === 'withdrawn' ? `Publish ${label} again` : `Publish ${label}`, 'primary', can.publish, why.publish, () => h.onPublish(m.classId, m.divisionId));
  if (scheduled && pub) {
    add('schedule', 'Change time', `Change the time for ${label}`, 'secondary', pub.can.schedule, pub.reasons.schedule, () => h.onSchedule(pub.classId, pub.divisionId));
    if (pub.can.cancelSchedule) add('cancel', 'Cancel schedule', `Cancel the schedule for ${label}`, 'secondary', true, null, () => h.onCancel(pub));
  } else {
    add('schedule', 'Schedule', `Schedule ${label}`, 'secondary', can.schedule, why.schedule, () => h.onSchedule(m.classId, m.divisionId));
  }
  if (pub) {
    add('withdraw', 'Withdraw', `Withdraw ${label}`, 'dangerSoft', pub.can.withdraw, pub.reasons.withdraw, () => h.onWithdraw(pub.classId, pub.divisionId));
    if (pub.can.corrections) add('corrections', 'Corrections', `Corrections for ${label}`, 'secondary', true, null, () => h.onCorrections(pub.classId, pub.divisionId));
    if (m.divisionId !== null && pub.can.corrections) add('sheet', 'Class sheet (CSV)', `Class sheet (CSV) of ${label}`, 'secondary', true, null, () => h.onClassSheet(pub));
  }
  return { defs, reasons };
}

function RowButtons({ m, schoolId, examId, h }: { m: Model; schoolId: string; examId: string; h: RowHandlers }) {
  const { defs } = actionsOf(m, h);
  return (
    <div className={styles.buttons}>
      {defs.map((d) => (
        <Button key={d.key} size="sm" variant={d.variant} aria-label={d.aria} disabled={d.disabled} title={d.reason ?? undefined} onClick={d.run}>
          {d.label}
        </Button>
      ))}
      {m.can.tracker && m.trackerDivisionId && (
        <ButtonLink size="sm" variant="secondary" to={resultsTrackerPath(schoolId, m.trackerDivisionId, `exam=${examId}`)} aria-label={`Open the tracker of ${m.label}`}>
          Tracker
        </ButtonLink>
      )}
    </div>
  );
}

/** The sentences under a row: the hold, what blocks it, the request number, a rejection, a withdrawal, corrections, and why a button is off. */
function RowNotes({ division, classRow, m, h }: { division: ResultsDivisionRowDto | null; classRow: ResultsClassRowDto | null; m: Model; h: RowHandlers }) {
  const { reasons } = actionsOf(m, h);
  const d = division;
  const scheduleTexts = classRow ? [...new Set(classRow.divisions.map((x) => x.scheduledText).filter((t): t is string => !!t))] : [];
  return (
    <div className={styles.notes}>
      {d?.status === 'scheduled' && d.held && d.heldText && <HeldChip text={d.heldText} />}
      {d?.scheduledText && <p className={page.small}>{d.scheduledText}</p>}
      {classRow && classRow.status === 'scheduled' && scheduleTexts.map((t) => <p key={t} className={page.small}>{t}</p>)}
      {d?.status === 'awaiting' && d.requestNo && (
        <p className={page.small}>
          {`Request ${d.requestNo}. `}
          {d.requestId && (
            <Link className={page.link} to={`/school/approvals?${resultsApprovalsQuery}&request=${d.requestId}`}>
              Open in Approvals
            </Link>
          )}
        </p>
      )}
      {d?.status === 'published' && d.publishedAt !== null && <p className={page.small}>{`Published ${stamp(d.publishedAt)}${d.publishedByName ? ` by ${d.publishedByName}` : ''}, version ${d.version}.`}</p>}
      {d?.status === 'withdrawn' && d.withdrawnAt !== null && <p className={page.small}>{`Withdrawn ${stamp(d.withdrawnAt)}${d.withdrawnByName ? ` by ${d.withdrawnByName}` : ''}${d.withdrawnReason ? `: ${d.withdrawnReason}` : ''}`}</p>}
      {d?.rejectedNote && <p className={page.danger}>{/^rejected/i.test(d.rejectedNote) ? d.rejectedNote : `Rejected: ${d.rejectedNote}`}</p>}
      {(d?.blockedReason ?? classRow?.blockedReason) && <p className={page.danger}>{d?.blockedReason ?? classRow?.blockedReason}</p>}
      {d && d.pendingChangeNos.length > 0 && !d.blockedReason && <p className={page.danger}>{`A marks change is waiting (${d.pendingChangeNos.join(', ')}).`}</p>}
      {d && d.corrections > 0 && <p className={page.small}>{`${d.corrections} ${d.corrections === 1 ? 'correction' : 'corrections'} after publishing.`}</p>}
      {reasons.filter((r) => r !== (d?.blockedReason ?? classRow?.blockedReason)).map((r) => (
        <p key={r} className={page.small}>
          {r}
        </p>
      ))}
    </div>
  );
}

const averageOf = (n: number | null): string => pct(n);
const seenOfClass = (c: ResultsClassRowDto): string => pct(c.seenPercent);
const seenOfDivision = (d: ResultsDivisionRowDto): string => (d.seenPercent === null ? '–' : `${d.seen} of ${d.families} (${d.seenPercent}%)`);

interface Props {
  schoolId: string;
  examId: string;
  classes: ResultsClassRowDto[];
  open: ReadonlySet<string>;
  onToggle: (classId: string) => void;
  handlers: RowHandlers;
}

/** The class table of c1 from 640 wide: one body per class with a figures row and an actions row, and the same pair for every open division. */
export function ResultsTable({ schoolId, examId, classes, open, onToggle, handlers }: Props) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className="sr-only">Result publication by class</caption>
        <thead>
          <tr>
            <th scope="col">Class</th>
            <th scope="col">Status</th>
            <th scope="col" className={styles.num}>
              Students
            </th>
            <th scope="col" className={styles.num}>
              Average
            </th>
            <th scope="col" className={styles.num}>
              Below pass
            </th>
            <th scope="col" className={styles.num}>
              Seen by parents
            </th>
            <th scope="col" className={styles.num}>
              Acknowledged
            </th>
          </tr>
        </thead>
        {classes.map((c) => {
          const m = classModel(c);
          const isOpen = open.has(c.classId);
          return (
            <tbody key={c.classId} className={styles.classBody}>
              <tr>
                <th scope="row">
                  <span className={styles.nameCell}>
                    {c.divisions.length > 0 && (
                      <IconButton
                        className={styles.expand}
                        size="sm"
                        label={isOpen ? `Hide divisions of ${c.label}` : `Show divisions of ${c.label}`}
                        aria-expanded={isOpen}
                        icon={isOpen ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                        onClick={() => onToggle(c.classId)}
                      />
                    )}
                    <span className={styles.className}>{c.label}</span>
                  </span>
                </th>
                <td>
                  <ResultStatusChip status={c.status} label={c.statusLabel} />
                </td>
                <td className={styles.num}>{c.students}</td>
                <td className={styles.num}>{averageOf(c.averagePercent)}</td>
                <td className={styles.num}>{c.belowPass}</td>
                <td className={styles.num}>{seenOfClass(c)}</td>
                <td className={styles.num}>{c.acknowledged}</td>
              </tr>
              <tr className={styles.actionsRow}>
                <td colSpan={7}>
                  <div className={styles.actionsCell}>
                    <RowNotes division={null} classRow={c} m={m} h={handlers} />
                    <RowButtons m={m} schoolId={schoolId} examId={examId} h={handlers} />
                  </div>
                </td>
              </tr>
              {isOpen &&
                c.divisions.map((d) => {
                  const dm = divisionModel(d);
                  return (
                    <Fragment key={d.divisionId}>
                      <tr className={styles.divRow}>
                        <th scope="row" className={styles.divName}>
                          {d.label}
                        </th>
                        <td>
                          <div className={page.stack}>
                            <ResultStatusChip status={d.status} label={d.statusLabel} />
                          </div>
                        </td>
                        <td className={styles.num}>{d.students}</td>
                        <td className={styles.num}>{averageOf(d.averagePercent)}</td>
                        <td className={styles.num}>{d.belowPass}</td>
                        <td className={styles.num}>{seenOfDivision(d)}</td>
                        <td className={styles.num}>{d.acknowledged}</td>
                      </tr>
                      <tr className={cn(styles.actionsRow, styles.divActions)}>
                        <td colSpan={7}>
                          <div className={styles.actionsCell}>
                            <RowNotes division={d} classRow={null} m={dm} h={handlers} />
                            <RowButtons m={dm} schoolId={schoolId} examId={examId} h={handlers} />
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.figure}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The same rows as cards on a phone: the class with its figures in two columns, its buttons stacked, and its divisions under "Show divisions". */
export function ResultsCards({ schoolId, examId, classes, open, onToggle, handlers }: Props) {
  return (
    <ul className={styles.cards} aria-label="Result publication by class">
      {classes.map((c) => {
        const m = classModel(c);
        const isOpen = open.has(c.classId);
        return (
          <li key={c.classId} className={styles.card}>
            <div className={styles.cardHead}>
              <strong className={styles.className}>{c.label}</strong>
              <ResultStatusChip status={c.status} label={c.statusLabel} />
            </div>
            <dl className={styles.figures}>
              <Figure label="Students">{c.students}</Figure>
              <Figure label="Average">{averageOf(c.averagePercent)}</Figure>
              <Figure label="Below pass">{c.belowPass}</Figure>
              <Figure label="Seen by parents">{seenOfClass(c)}</Figure>
              <Figure label="Acknowledged">{c.acknowledged}</Figure>
            </dl>
            <RowNotes division={null} classRow={c} m={m} h={handlers} />
            <RowButtons m={m} schoolId={schoolId} examId={examId} h={handlers} />
            {c.divisions.length > 0 && (
              <Button variant="ghost" size="sm" aria-expanded={isOpen} onClick={() => onToggle(c.classId)}>
                {isOpen ? `Hide divisions of ${c.label}` : `Show divisions of ${c.label}`}
              </Button>
            )}
            {isOpen && (
              <ul className={styles.divisionCards} aria-label={`Divisions of ${c.label}`}>
                {c.divisions.map((d) => {
                  const dm = divisionModel(d);
                  return (
                    <li key={d.divisionId} className={cn(styles.card, styles.cardDivision)}>
                      <div className={styles.cardHead}>
                        <strong>{d.label}</strong>
                        <ResultStatusChip status={d.status} label={d.statusLabel} />
                      </div>
                      <dl className={styles.figures}>
                        <Figure label="Students">{d.students}</Figure>
                        <Figure label="Average">{averageOf(d.averagePercent)}</Figure>
                        <Figure label="Below pass">{d.belowPass}</Figure>
                        <Figure label="Seen by parents">{seenOfDivision(d)}</Figure>
                        <Figure label="Acknowledged">{d.acknowledged}</Figure>
                      </dl>
                      <RowNotes division={d} classRow={null} m={dm} h={handlers} />
                      <RowButtons m={dm} schoolId={schoolId} examId={examId} h={handlers} />
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
