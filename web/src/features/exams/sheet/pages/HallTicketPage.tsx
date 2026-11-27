import { Download, Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { HallTicketDto, HallTicketLogInputDto } from '@/api/dto/examSheet';
import {
  useGetHallTicketQuery,
  useGetParentHallTicketQuery,
  useGetStudentHallTicketQuery,
  useLogHallTicketMutation,
  useLogParentHallTicketMutation,
  useLogStudentHallTicketMutation,
} from '@/api/endpoints/examSheet';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, PageHeader } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { HallTicketSheet, ticketText } from '../parts/HallTicketSheet';
import { hallTicketsPath, PARENT_EXAMS_PATH, STUDENT_EXAMS_PATH, type TicketViewer } from '../sheetUi';
import styles from '../sheet.module.css';

interface BodyProps {
  ticket: HallTicketDto;
  viewer: TicketViewer;
  backTo: string;
  backLabel: string;
  log: (kind: HallTicketLogInputDto['kind']) => Promise<unknown>;
}

/** Preview, print and download of one ticket. Each use is written to the ticket log (kind preview, print, download), once per opening for the preview. */
function TicketBody({ ticket, viewer, backTo, backLabel, log }: BodyProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const logged = useRef<string | null>(null);

  useEffect(() => {
    if (logged.current === ticket.id) return;
    logged.current = ticket.id;
    void log('preview').catch(() => undefined);
    // The preview is logged once for each ticket opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.id]);

  const run = async (kind: 'print' | 'download') => {
    setProblem(null);
    try {
      await log(kind);
      if (kind === 'print') window.print();
      else downloadText(`hall-ticket-${ticket.student.admissionNo}-v${ticket.version}.txt`, ticketText(ticket), 'text/plain;charset=utf-8');
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <div className={styles.ticketPage}>
      <div className="no-print">
        <PageHeader
          title={`Hall ticket of ${ticket.student.name}`}
          subtitle={`${ticket.exam.name}, ${ticket.exam.yearName}. ${ticket.versionText}.`}
          breadcrumb={[{ label: backLabel, to: backTo }, { label: ticket.student.name }]}
          actions={
            <div className={styles.headActions}>
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => void run('download')}>
                Download
              </Button>
              <Button iconLeft={<Printer size={16} aria-hidden="true" />} onClick={() => void run('print')}>
                Print
              </Button>
            </div>
          }
        />
        <div className={styles.tags}>
          <Badge tone={ticket.status === 'current' ? 'success' : 'warning'}>{ticket.status === 'current' ? 'Current' : 'Replaced'}</Badge>
          {viewer === 'staff' && <Badge tone="neutral">Preview of what the family sees</Badge>}
        </div>
        {ticket.status === 'replaced' && <Alert tone="warning">{ticket.replacedText ?? 'The date sheet changed after this ticket was made. A newer ticket replaces it.'}</Alert>}
        {viewer === 'staff' && ticket.status === 'current' && ticket.replacedText && <Alert tone="info">{ticket.replacedText}</Alert>}
        {!ticket.student.roll && <Alert tone="warning">This student has no roll number yet, so the ticket cannot be given out.</Alert>}
        {problem && <Alert tone="danger">{problem}</Alert>}
      </div>
      <HallTicketSheet ticket={ticket} />
      <div className="no-print">
        <ButtonLink to={backTo} variant="secondary">
          {`Back to ${backLabel.toLowerCase()}`}
        </ButtonLink>
      </div>
    </div>
  );
}

/** a11, staff: `/schools/:schoolId/exams/tickets/:ticketId`. Opened from a10. */
export function StaffHallTicketPage() {
  const { schoolId } = useSchoolArea();
  const { ticketId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetHallTicketQuery({ schoolId, ticketId });
  const [logTicket] = useLogHallTicketMutation();
  useDocumentTitle(data ? `Hall ticket: ${data.student.name}` : 'Hall ticket');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <TicketBody
            ticket={data}
            viewer="staff"
            backTo={hallTicketsPath(schoolId, data.exam.id)}
            backLabel="Hall tickets"
            log={(kind) => logTicket({ schoolId, ticketId, body: { kind } }).unwrap()}
          />
        )}
      </QueryState>
    </div>
  );
}

/** a11, parent: `/parent/exams/tickets/:ticketId`. Only a ticket of the family's own child opens. */
export function ParentHallTicketPage() {
  const { ticketId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetParentHallTicketQuery({ ticketId });
  const [logTicket] = useLogParentHallTicketMutation();
  useDocumentTitle(data ? `Hall ticket: ${data.student.name}` : 'Hall ticket');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <TicketBody ticket={data} viewer="parent" backTo={PARENT_EXAMS_PATH} backLabel="Exams" log={(kind) => logTicket({ ticketId, body: { kind } }).unwrap()} />}
      </QueryState>
    </div>
  );
}

/** a11, student: `/student/exams/tickets/:ticketId`. */
export function StudentHallTicketPage() {
  const { ticketId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetStudentHallTicketQuery({ ticketId });
  const [logTicket] = useLogStudentHallTicketMutation();
  useDocumentTitle(data ? `Hall ticket: ${data.exam.name}` : 'Hall ticket');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <TicketBody ticket={data} viewer="student" backTo={STUDENT_EXAMS_PATH} backLabel="Exams" log={(kind) => logTicket({ ticketId, body: { kind } }).unwrap()} />}
      </QueryState>
    </div>
  );
}
