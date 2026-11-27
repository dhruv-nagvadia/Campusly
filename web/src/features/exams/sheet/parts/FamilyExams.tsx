import { CalendarOff, ClipboardList, FileText, Ticket, Users } from 'lucide-react';
import type { ExamFamilyDto, ExamFamilyPaperDto } from '@/api/dto/examSheet';
import { Alert, Badge, ButtonLink, Card, EmptyState, Tabs } from '@/components/ui';
import { dayAndDate } from '@/domain/examSchedule';
import { cn } from '@/lib/cn';
import { parentResultsPath, STUDENT_RESULTS_PATH } from '@/features/exams/results/resultsUi';
import { parentTicketPath, rangeText, stampText, studentTicketPath, timeRange } from '../sheetUi';
import styles from '../sheet.module.css';

interface FamilyProps {
  data: ExamFamilyDto;
  viewer: 'parent' | 'student';
  busy?: boolean;
  onChild?: (studentId: string) => void;
}

const COUNT_TONE = { before: 'info', today: 'warning', started: 'warning', over: 'neutral' } as const;

/** "Wed" and "9 Dec" for the date tile of a paper. */
function tileOf(date: string): { day: string; date: string } {
  const [day = '', ...rest] = dayAndDate(date).split(' ');
  return { day, date: rest.join(' ') };
}

function PaperCard({ p }: { p: ExamFamilyPaperDto }) {
  const t = tileOf(p.date);
  return (
    <li className={styles.paperCard}>
      <div className={styles.when} aria-hidden="true">
        <span className={styles.whenDay}>{t.day}</span>
        <span className={styles.whenDate}>{t.date}</span>
      </div>
      <div className={styles.paperBody}>
        <h3 className={styles.paperSubject}>{p.subjectName}</h3>
        <p className={styles.small}>{`${dayAndDate(p.date)}, ${timeRange(p.start, p.end)}${p.reporting ? `. Report by ${p.reporting}` : ''}. Room: ${p.room}.`}</p>
        <p className={styles.small}>{p.syllabus ? `${p.syllabusLabel}: ${p.syllabus}` : 'The syllabus has not been shared yet.'}</p>
        {p.changedTag && (
          <div className={styles.tags}>
            <Badge tone="info">{p.changedTag}</Badge>
          </div>
        )}
      </div>
    </li>
  );
}

/** a12 (parent) and a13 (student): the next exam of a child with the papers, the countdown, the changes and the hall ticket. Every state has its own sentence. */
export function FamilyExams({ data, viewer, busy, onChild }: FamilyProps) {
  const kids = data.children;
  const who = viewer === 'parent' ? kids.find((k) => k.studentId === data.childId) : data.self;
  const ticketTo = (id: string): string => (viewer === 'parent' ? parentTicketPath(id) : studentTicketPath(id));

  const resultsCard = (
    <Card title="Results and report card">
      <p className={styles.small}>
        <FileText size={14} aria-hidden="true" /> {data.resultsText}
      </p>
      <p className={styles.small}>{data.reportCardText}</p>
      <div className={styles.row}>
        <ButtonLink to={viewer === 'parent' ? parentResultsPath(data.childId ?? undefined) : STUDENT_RESULTS_PATH} variant="secondary" size="sm">
          Open results
        </ButtonLink>
        {!!data.resultsNew && data.resultsNew > 0 && <Badge tone="accent">{`${data.resultsNew} new`}</Badge>}
      </div>
    </Card>
  );
  if (data.state === 'no_child') {
    return <EmptyState icon={Users} title={data.emptyText ?? 'No child is linked to this mobile number. Ask the school office.'} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />;
  }
  return (
    <div className={cn(styles.stack, busy && styles.muted)} aria-busy={busy || undefined}>
      {viewer === 'parent' && kids.length > 1 && onChild && <Tabs label="Choose a child" items={kids.map((c) => ({ id: c.studentId, label: c.name }))} value={data.childId ?? ''} onChange={onChild} />}
      {who && <p className={styles.small}>{`${who.name}, ${who.classLabel}${data.yearName ? `. ${data.yearName}` : ''}`}</p>}
      {data.state !== 'ok' || !data.exam ? (
        <>
          <EmptyState icon={data.state === 'no_year' ? CalendarOff : ClipboardList} title={data.emptyText ?? 'No exam to show yet.'}>
            {data.state === 'not_shared' || data.state === 'not_yet' ? 'It shows here as soon as the school shares it.' : undefined}
          </EmptyState>
          {data.state !== 'no_year' && resultsCard}
        </>
      ) : (
        <div className={styles.twoCol}>
          <div className={styles.examCard}>
            <div className={styles.examHead}>
              <h2 className={styles.examName}>{`${data.exam.name}, ${rangeText(data.exam.from, data.exam.to)}`}</h2>
              <Badge tone={COUNT_TONE[data.exam.daysState]}>{data.exam.daysText}</Badge>
            </div>
            <p className={styles.small}>{`${data.exam.termName}. ${data.exam.versionText}.`}</p>
            <ul className={styles.paperCards} aria-label={`Papers of ${data.exam.name}`}>
              {data.exam.papers.map((p) => (
                <PaperCard key={p.paperId} p={p} />
              ))}
            </ul>
            {data.exam.changes.length > 0 && (
              <Card title="Changes">
                <ul className={styles.changes} aria-label="Changes to the date sheet">
                  {data.exam.changes.map((c) => (
                    <li key={`${c.at}-${c.text}`} className={styles.change}>
                      <p className={styles.strong}>{c.text}</p>
                      <p className={styles.small}>{stampText(c.at)}</p>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
          <div className={styles.side}>
            <Card title="Hall ticket">
              {data.exam.ticket.ready && data.exam.ticket.ticketId ? (
                <div className={styles.stack}>
                  {data.exam.ticket.text && <Alert tone="info">{data.exam.ticket.text}</Alert>}
                  <p className={styles.small}>{`Version ${data.exam.ticket.version ?? 1}. Print it or keep it on the phone.`}</p>
                  <ButtonLink to={ticketTo(data.exam.ticket.ticketId)} iconLeft={<Ticket size={16} aria-hidden="true" />}>
                    Open the hall ticket
                  </ButtonLink>
                </div>
              ) : (
                <Alert tone="warning">{data.exam.ticket.text ?? 'The hall ticket is not ready. Please contact the class teacher.'}</Alert>
              )}
            </Card>
            {data.later.length > 0 && (
              <Card title="Later exams">
                <ul className={styles.changes} aria-label="Later exams">
                  {data.later.map((l) => (
                    <li key={l.examId} className={styles.change}>
                      <span className={styles.strong}>{l.name}</span>
                      <span className={styles.small}>{rangeText(l.from, l.to)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {resultsCard}
          </div>
        </div>
      )}
    </div>
  );
}
