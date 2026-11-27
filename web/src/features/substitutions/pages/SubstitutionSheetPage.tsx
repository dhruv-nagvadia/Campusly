import { Lock, Printer, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { SheetDto, SheetRowDto } from '@/api/dto/substitutions';
import { useGetSubstitutionSheetQuery, useShareSubstitutionSheetMutation } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, EmptyState, PageHeader, TextField, useToast } from '@/components/ui';
import { BOARD_DAYS_AHEAD } from '@/domain/substitution';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { addDays, istDay } from '../../fees/parts/today';
import { SubstitutionNav } from '../parts/SubstitutionNav';
import styles from '../sheet.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const SUBTITLE = 'The proxies of one day on a single page. Print it or share it with the teachers who cover.';
const NO_SHARE = 'Only the people who run the chart share the sheet.';
const OPEN_COVER = 'Open: no cover yet';

const weekdayOf = (iso: string): string => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] ?? '';
const periodsWord = (n: number): string => (n === 1 ? '1 period still has' : `${n} periods still have`);

/** Flow 13e, screen E8: the substitutions of one day as a printable A4 page, and sharing it with the teachers who cover. */
export function SubstitutionSheetPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Substitution sheet');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = istDay();
  const last = addDays(today, BOARD_DAYS_AHEAD);
  const asked = params.get('date') ?? '';
  const date = DATE_RE.test(asked) ? asked : undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetSubstitutionSheetQuery({ schoolId, ...(date ? { date } : {}) });
  const [share, { isLoading: sharing }] = useShareSubstitutionSheetMutation();
  const [shareError, setShareError] = useState<string | null>(null);

  // ?print=1 opens the browser print dialog once the sheet is on the screen, one time only.
  const auto = useRef(params.get('print') === '1');
  useEffect(() => {
    if (!data || !auto.current) return;
    auto.current = false;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [data]);

  const shown = data?.date ?? date ?? today;
  const goTo = (next: string) => {
    if (!DATE_RE.test(next) || next < today || next > last) return;
    setShareError(null);
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.set('date', next);
        q.delete('print');
        return q;
      },
      { replace: true },
    );
  };

  const runShare = async () => {
    setShareError(null);
    try {
      const res = await share({ schoolId, date: shown }).unwrap();
      toast(res.message);
    } catch (e) {
      setShareError(errorMessage(e));
    }
  };

  const denied = isApiError(error) && error.status === 403;
  const canManage = !!data?.can.manage;

  const header = (
    <PageHeader
      title="Substitution sheet"
      subtitle={SUBTITLE}
      actions={
        data && (
          <>
            {canManage && (
              <Button variant="secondary" iconLeft={<Send size={16} aria-hidden="true" />} loading={sharing} onClick={() => void runShare()}>
                Share with teachers
              </Button>
            )}
            <Button iconLeft={<Printer size={16} aria-hidden="true" />} onClick={() => window.print()}>
              Print
            </Button>
          </>
        )
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <SubstitutionNav schoolId={schoolId} />
        <EmptyState icon={Lock} title="You do not have access to the substitution chart.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={`${styles.screenPart} no-print`}>
        {header}
        <SubstitutionNav schoolId={schoolId} can={data?.can} />
        <div className={styles.dateRow}>
          <Button variant="secondary" size="sm" disabled={shown <= today} onClick={() => goTo(addDays(shown, -1))}>
            Previous day
          </Button>
          <TextField
            className={styles.dateField}
            label="Day"
            type="date"
            min={today}
            max={last}
            value={shown}
            onChange={(e) => goTo(e.target.value)}
            helper={`Today and the next ${BOARD_DAYS_AHEAD} days.`}
          />
          <Button variant="secondary" size="sm" disabled={shown >= last} onClick={() => goTo(addDays(shown, 1))}>
            Next day
          </Button>
          {shown <= today && <p className={`${styles.small} ${styles.dateNote}`}>Earlier days are on the Log tab.</p>}
        </div>
        {data && !canManage && <p className={styles.small}>{data.can.readOnlyReason ? `${data.can.readOnlyReason} ${NO_SHARE}` : NO_SHARE}</p>}
        {shareError && <Alert tone="danger">{shareError}</Alert>}
        {data && data.open > 0 && (
          <Alert
            tone="warning"
            action={
              <Link to={`/schools/${schoolId}/substitutions?date=${data.date}`} aria-label={`Open the board for ${data.dateText}`}>
                Open the board
              </Link>
            }
          >
            {`${periodsWord(data.open)} no cover. Assign them on the Board before you print.`}
          </Alert>
        )}
      </div>
      <div aria-busy={isFetching || undefined}>
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
          {data && <Sheet data={data} />}
        </QueryState>
      </div>
    </div>
  );
}

function Sheet({ data }: { data: SheetDto }) {
  const caption = `Substitutions on ${data.dateText}`;
  const covered = (r: SheetRowDto): string => r.coverText || OPEN_COVER;
  return (
    <article className={styles.sheet} aria-label={caption}>
      <div className={styles.school}>
        <p className={styles.schoolName}>{data.schoolName}</p>
        <h2 className={styles.title}>Substitution sheet</h2>
      </div>
      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>Day</dt>
          <dd>{`${weekdayOf(data.date)}, ${data.dateText}`}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Prepared by</dt>
          <dd>{data.preparedBy}</dd>
        </div>
        {data.revisedAt && (
          <div className={styles.fact}>
            <dt>Revised</dt>
            <dd>{data.revisedAt}</dd>
          </div>
        )}
      </dl>

      <h3 className={styles.heading}>Periods and who covers them</h3>
      {data.rows.length === 0 ? (
        <p className={styles.muted}>No proxy is needed on this day.</p>
      ) : (
        <>
          <div className={styles.tableWide}>
            <table className={styles.table}>
              <caption className="sr-only">{caption}</caption>
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Time</th>
                  <th scope="col">Class</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Absent teacher</th>
                  <th scope="col">Covered by</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={`${r.period}|${r.divisionLabel}|${r.timeText}|${r.absentName}`}>
                    <td>{r.period}</td>
                    <td className={styles.time}>{r.timeText}</td>
                    <td>{r.divisionLabel}</td>
                    <td>{r.subject ?? '-'}</td>
                    <td>{r.absentName}</td>
                    <td className={r.coverText ? undefined : styles.openText}>{covered(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={styles.cards} aria-label={caption}>
            {data.rows.map((r) => (
              <li key={`${r.period}|${r.divisionLabel}|${r.timeText}|${r.absentName}`} className={styles.card}>
                <div className={styles.cardHead}>
                  <span>{`${r.period}, ${r.divisionLabel}`}</span>
                  <span className={styles.time}>{r.timeText}</span>
                </div>
                {r.subject && <span className={styles.small}>{r.subject}</span>}
                <span>{`Absent: ${r.absentName}`}</span>
                <span className={r.coverText ? undefined : styles.openText}>{`Covered by: ${covered(r)}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {data.away.length > 0 && (
        <>
          <h3 className={styles.heading}>Away today</h3>
          <ul className={styles.away}>
            {data.away.map((a) => (
              <li key={`${a.name}|${a.sourceText}`}>{`${a.name}: ${a.sourceText}`}</li>
            ))}
          </ul>
        </>
      )}
      {data.open > 0 && <p className={styles.openText}>{`${periodsWord(data.open)} no cover yet.`}</p>}
      <p className={styles.foot}>Printed from Campusly</p>
    </article>
  );
}
