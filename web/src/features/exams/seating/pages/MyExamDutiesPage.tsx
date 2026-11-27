import { Clock, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MyDutiesDto, MyDutyDto } from '@/api/dto/examSeating';
import { useGetMyDutiesQuery } from '@/api/endpoints/examSeating';
import { useAppSelector } from '@/app/hooks';
import { Alert, Badge, Button, Card, EmptyState, PageHeader } from '@/components/ui';
import { DUTY_ROLE_LABELS } from '@/domain/examSeating';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { dayText, stampText } from '../../sheet/sheetUi';
import { refused, SeatingQueryState } from '../parts/SeatingQueryState';
import styles from '../duties.module.css';

/** Flow 15a-3, screen a17 (route `/schools/:schoolId/exams/duties/mine`): the caller's own published invigilation duties, what changed, and the proxy line. Nothing here is editable. */
export function MyExamDutiesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('My exam duties');
  const { data, isLoading, error, refetch } = useGetMyDutiesQuery({ schoolId });
  return (
    <div className={styles.page}>
      {(!data || refused(error)) && <PageHeader title="My exam duties" subtitle="Where and when you invigilate." />}
      <SeatingQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && <MyDuties data={data} />}
      </SeatingQueryState>
    </div>
  );
}

/** One duty card: the time and the room first, then the exam, the classes and the role. A reserve has no room and says when to be free. */
function DutyCard({ d }: { d: MyDutyDto }) {
  const reserve = d.role === 'reserve';
  return (
    <li className={d.state === 'today' ? `${styles.myCard} ${styles.myToday}` : styles.myCard} aria-label={`${d.examName}, ${dayText(d.date)}`}>
      <p className={styles.myTime}>{`${d.start} to ${d.end}`}</p>
      <p className={styles.myDate}>{dayText(d.date)}</p>
      {reserve ? <p className={styles.myRoom}>{`Reserve: be free from ${d.start} to ${d.end}`}</p> : <p className={styles.myRoom}>{d.roomText ?? d.roomName ?? 'Room to be told'}</p>}
      <div className={styles.tags}>
        <Badge tone={reserve ? 'info' : 'accent'}>{DUTY_ROLE_LABELS[d.role]}</Badge>
        {d.state === 'today' && <Badge tone="success">Today</Badge>}
        {d.state === 'done' && <Badge tone="neutral">Done</Badge>}
      </div>
      <p className={styles.small}>{d.examName}</p>
      {!reserve && d.classesText && <p className={styles.small}>{d.classesText}</p>}
      {d.state !== 'done' && <p className={styles.small}>{`Report by ${d.reportBy}`}</p>}
      {d.changedTag && <Badge tone="warning">{d.changedTag}</Badge>}
    </li>
  );
}

function MyDuties({ data }: { data: MyDutiesDto }) {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isTeacher = workspace?.kind === 'school' && workspace.roleKey === 'teacher';
  const none = data.upcoming.length === 0 && data.past.length === 0;
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="My exam duties"
          subtitle={data.nextText ?? 'Where and when you invigilate.'}
          actions={
            <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled={none} title={none ? 'You have no exam duties to print.' : undefined} onClick={() => window.print()}>
              Print
            </Button>
          }
        />
      </div>

      {data.notices.length > 0 && (
        <Card title="Changes" aria-label="Changes">
          <ul className={styles.noticeList}>
            {data.notices.map((n) => (
              <li key={n.id} className={styles.stack}>
                <p className={styles.strong}>{n.text}</p>
                <p className={styles.small}>{stampText(n.at)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {none && <EmptyState icon={Clock} title={data.emptyText ?? 'You have no exam duties.'}>Your duties appear here after the exam cell publishes them. You are told by message too.</EmptyState>}

      {data.upcoming.length > 0 && (
        <section className={styles.stack} aria-labelledby="my-upcoming">
          <h2 id="my-upcoming" className={styles.roomName}>
            Coming up
          </h2>
          <ul className={styles.myLayout} aria-label="Coming up">
            {data.upcoming.map((d) => (
              <DutyCard key={d.id} d={d} />
            ))}
          </ul>
          {data.coveredText && (
            <Alert tone="info">
              {data.coveredText}
              {isTeacher && (
                <>
                  {' '}
                  <Link to="/school/my-proxies">Open My proxies</Link>
                </>
              )}
            </Alert>
          )}
        </section>
      )}

      {data.upcoming.length === 0 && !none && <p className={styles.muted}>You have no duty coming up.</p>}

      {data.past.length > 0 && (
        <section className={styles.stack} aria-labelledby="my-done">
          <h2 id="my-done" className={styles.roomName}>
            Done
          </h2>
          <ul className={styles.myLayout} aria-label="Done">
            {data.past.map((d) => (
              <DutyCard key={d.id} d={d} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
