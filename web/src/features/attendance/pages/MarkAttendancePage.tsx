import { CalendarOff, SearchX, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { TodayCardDto } from '@/api/dto/attendance';
import { useGetAttendanceTodayQuery } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, TextField } from '@/components/ui';
import { HOLIDAY_TEXT } from '@/domain/attendance';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { DivisionStateBadge, registerPath } from '../attendanceUi';
import { periodsPath } from '../periodUi';
import styles from '../mark.module.css';

const NO_DIVISIONS_TEXT = 'You are not a class teacher in this school.';

interface Group {
  key: string;
  title: string;
  cards: TodayCardDto[];
}

/** Flow 13b, screen B1 (cards): the divisions the person may mark today. Office users see every division, grouped by class. */
export function MarkAttendancePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Attendance');
  const { data, isLoading, error, refetch } = useGetAttendanceTodayQuery({ schoolId });

  return (
    <div className={styles.page}>
      <PageHeader title="Attendance" subtitle={data ? `${data.dateText}${data.yearName ? ` · ${data.yearName}` : ''}` : 'Take the register of your division.'} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Body schoolId={schoolId} noSchool={data.noSchool} note={data.note} cards={data.cards} />}
      </QueryState>
    </div>
  );
}

function Body({ schoolId, noSchool, note, cards }: { schoolId: string; noSchool: string | null; note: string | null; cards: TodayCardDto[] }) {
  const [search, setSearch] = useState('');
  // An office user sees divisions that are not theirs: that is when the search box and the class groups help.
  const office = cards.some((c) => !c.mine);

  const groups = useMemo<Group[]>(() => {
    const q = search.trim().toLowerCase();
    const shown = q ? cards.filter((c) => [c.label, c.classLabel, c.classTeacher ?? ''].some((t) => t.toLowerCase().includes(q))) : cards;
    if (!office) return shown.length > 0 ? [{ key: 'mine', title: '', cards: shown }] : [];
    const out: Group[] = [];
    const mine = shown.filter((c) => c.mine);
    if (mine.length > 0) out.push({ key: 'mine', title: 'Your divisions', cards: mine });
    for (const c of shown.filter((x) => !x.mine)) {
      const last = out.find((g) => g.key === `class:${c.classLabel}`);
      if (last) last.cards.push(c);
      else out.push({ key: `class:${c.classLabel}`, title: c.classLabel, cards: [c] });
    }
    return out;
  }, [cards, office, search]);

  if (noSchool) {
    return (
      <Card>
        <EmptyState icon={CalendarOff} title={HOLIDAY_TEXT(noSchool)}>
          Attendance is not taken on a day without school.
        </EmptyState>
      </Card>
    );
  }
  if (cards.length === 0) {
    return (
      <Card>
        <EmptyState icon={UserX} title={note ?? NO_DIVISIONS_TEXT}>
          {note ? undefined : 'Ask the Principal if you should be the class teacher of a division.'}
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      {note && <Alert tone="info">{note}</Alert>}
      {office && (
        <TextField
          className={styles.toolbar}
          label="Find a division"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="5-A, a class or a teacher"
        />
      )}
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={SearchX}
            title="No division matches your search"
            actions={
              <Button variant="secondary" onClick={() => setSearch('')}>
                Clear search
              </Button>
            }
          />
        </Card>
      ) : (
        groups.map((g) => (
          <section key={g.key} className={styles.group} aria-label={g.title || 'Divisions'}>
            {g.title && <h2 className={styles.groupTitle}>{g.title}</h2>}
            <ul className={styles.grid}>
              {g.cards.map((c) => (
                <li key={c.divisionId}>
                  <DivisionCard schoolId={schoolId} card={c} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

/** "HH:MM" of the local clock. */
function nowHhmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function DivisionCard({ schoolId, card: c }: { schoolId: string; card: TodayCardDto }) {
  const marked = c.state === 'marked' || c.state === 'marked_late';
  const take = c.canMark && !c.periodWise && c.state === 'not_marked';
  const open = c.state !== 'no_school';
  const parts = marked
    ? [`${c.counts.present} present`, `${c.counts.absent} absent`, ...(c.counts.late > 0 ? [`${c.counts.late} late`] : []), ...(c.counts.half > 0 ? [`${c.counts.half} half day`] : []), ...(c.counts.leave > 0 ? [`${c.counts.leave} on leave`] : [])]
    : [];
  return (
    <article className={styles.card} aria-label={`Division ${c.label}`}>
      <div className={styles.cardHead}>
        <h3 className={styles.label}>{c.label}</h3>
        <DivisionStateBadge state={c.state} markedAt={c.markedAt} />
      </div>
      <ul className={styles.facts}>
        <li>{c.classTeacher ? `Class teacher: ${c.classTeacher}` : 'No class teacher yet'}</li>
        <li>{`${c.counts.total} ${c.counts.total === 1 ? 'student' : 'students'}`}</li>
        {parts.length > 0 && <li className={styles.counts}>{parts.join(', ')}</li>}
        {marked && c.markedBy && <li>{`Marked by ${c.markedBy}`}</li>}
        {open && !c.periodWise && <li>{nowHhmm() < c.cutoff ? `Until ${c.cutoff}` : `Cut-off ${c.cutoff} has passed`}</li>}
        {c.periodWise ? <li>Period-wise: filled from the first period</li> : !c.canMark && <li>Read only for you</li>}
      </ul>
      {open && c.periodWise && (
        <div className={styles.cardAction}>
          <ButtonLink to={periodsPath(schoolId)} aria-label={`My periods, ${c.label}`}>
            My periods
          </ButtonLink>
          <ButtonLink to={registerPath(schoolId, c.divisionId)} variant="secondary" aria-label={`Open, ${c.label}`}>
            Open
          </ButtonLink>
        </div>
      )}
      {open && !c.periodWise && (
        <div className={styles.cardAction}>
          <ButtonLink to={registerPath(schoolId, c.divisionId)} variant={take ? 'primary' : 'secondary'} aria-label={`${take ? 'Take attendance' : 'Open'}, ${c.label}`}>
            {take ? 'Take attendance' : 'Open'}
          </ButtonLink>
        </div>
      )}
    </article>
  );
}
