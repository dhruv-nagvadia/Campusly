import type { HallTicketDto } from '@/api/dto/examSheet';
import { formatDate } from '@/lib/format';
import { dayText, publicTicketPath, timeRange } from '../sheetUi';
import styles from '../sheet.module.css';

/** The ticket itself (a11): school, student, the papers of the date sheet, the instructions and the code of the public check page. It is what is printed. */
export function HallTicketSheet({ ticket }: { ticket: HallTicketDto }) {
  const s = ticket.student;
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const ids = [ticket.school.udise ? `UDISE ${ticket.school.udise}` : null, ticket.school.affiliationNo ? `Affiliation ${ticket.school.affiliationNo}` : null].filter(Boolean).join(' · ');
  return (
    <article className={styles.ticket} aria-label={`Hall ticket of ${s.name}`}>
      <header className={styles.ticketHead}>
        <p className={styles.ticketSchool}>{ticket.school.name}</p>
        {ids && <p className={styles.small}>{ids}</p>}
        <h2 className={styles.ticketTitle}>{`Hall ticket: ${ticket.exam.name}`}</h2>
        <p className={styles.small}>{`${ticket.exam.termName}, ${ticket.exam.yearName}. ${ticket.versionText}.`}</p>
      </header>
      <div className={styles.ticketStudent}>
        <dl className={styles.facts}>
          <dt>Student</dt>
          <dd className={styles.strong}>{s.name}</dd>
          <dt>Admission number</dt>
          <dd>{s.admissionNo}</dd>
          <dt>Class</dt>
          <dd>{`${s.classLabel}, division ${s.divisionLabel}`}</dd>
          <dt>Roll number</dt>
          <dd>{s.roll ?? 'Not given yet'}</dd>
          {ticket.seat && (
            <>
              <dt>Seat</dt>
              <dd>{ticket.seat}</dd>
            </>
          )}
        </dl>
        {ticket.showPhoto && <div className={styles.photo}>{s.photoName ? s.photoName : 'Photo missing'}</div>}
      </div>
      <div className={styles.ticketScroll}>
        <table className={styles.ticketTable}>
          <caption className="sr-only">{`Papers of ${ticket.exam.name}`}</caption>
          <thead>
            <tr>
              <th scope="col">Subject</th>
              <th scope="col">Date</th>
              <th scope="col">Time</th>
              <th scope="col">Report by</th>
              <th scope="col">Room</th>
            </tr>
          </thead>
          <tbody>
            {ticket.papers.map((p) => (
              <tr key={`${p.subjectName}-${p.date}-${p.start}`}>
                <td>{p.subjectName}</td>
                <td>{dayText(p.date)}</td>
                <td>{timeRange(p.start, p.end)}</td>
                <td>{p.reporting}</td>
                <td>{p.room}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ticket.instructions && <p className={styles.instructions}>{ticket.instructions}</p>}
      <footer className={styles.ticketFoot}>
        <div>
          <p className={styles.small}>{`Made on ${formatDate(ticket.generatedAt)}.`}</p>
          <p className={styles.small}>
            {'Check this ticket at '}
            <span className={styles.code}>{`${origin}${publicTicketPath(ticket.code)}`}</span>
          </p>
        </div>
        {ticket.showSignature && <p className={styles.signature}>{ticket.principalName ? `Principal, ${ticket.principalName}` : 'Principal'}</p>}
      </footer>
    </article>
  );
}

/** A plain text copy of the ticket for "Download". */
export function ticketText(t: HallTicketDto): string {
  const lines = [
    t.school.name,
    `Hall ticket: ${t.exam.name} (${t.exam.termName}, ${t.exam.yearName})`,
    t.versionText,
    '',
    `Student: ${t.student.name}`,
    `Admission number: ${t.student.admissionNo}`,
    `Class: ${t.student.classLabel}, division ${t.student.divisionLabel}`,
    `Roll number: ${t.student.roll ?? 'Not given yet'}`,
    '',
  ];
  for (const p of t.papers) lines.push(`${p.subjectName}: ${dayText(p.date)}, ${timeRange(p.start, p.end)}, report by ${p.reporting}, ${p.room}`);
  if (t.instructions) lines.push('', t.instructions);
  lines.push('', `Check code: ${t.code}`);
  return lines.join('\r\n');
}
