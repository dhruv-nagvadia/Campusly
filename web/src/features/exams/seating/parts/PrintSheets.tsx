import type { DutyRosterDto, SeatingPrintDto, SeatingPrintPageDto } from '@/api/dto/examSeating';
import { Avatar } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { dayText, stampText } from '../../sheet/sheetUi';
import { plural } from '../seatingUi';
import styles from '../seatingPrint.module.css';

/** "Plan version 2, Final" for the foot of a room list. */
const planLine = (p: SeatingPrintPageDto): string => `Plan version ${p.planVersion}, ${p.planStatus === 'final' ? 'Final' : 'Draft'}`;

function SheetHead({ print, title }: { print: SeatingPrintDto; title: string }) {
  return (
    <header className={styles.head}>
      <Avatar name={print.school.name} size="lg" />
      <div className={styles.headText}>
        <p className={styles.school}>{print.school.name}</p>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.line}>{`${print.exam.name}, ${print.exam.termName}, ${print.exam.yearName}`}</p>
      </div>
    </header>
  );
}

function Foot({ print, extra }: { print: SeatingPrintDto; extra?: string }) {
  return (
    <footer className={styles.foot}>
      {print.draftNote && <p className={styles.draft}>{print.draftNote}</p>}
      <p className={styles.line}>{`${extra ? `${extra}. ` : ''}Printed by ${print.printedBy}, ${stampText(print.printedAt)}.`}</p>
    </footer>
  );
}

/** One A4 page per room and sitting: the students in seat order with their roll, admission number and division, the invigilators, the total. */
export function RoomListSheet({ print, page }: { print: SeatingPrintDto; page: SeatingPrintPageDto }) {
  const withSeat = page.rows.some((r) => r.seatNo !== null);
  return (
    <article className={styles.sheet} aria-label={`Room list of ${page.roomName}, ${dayText(page.sitting.date)}, ${page.sitting.timeText}`}>
      <SheetHead print={print} title={`Room list: ${page.roomName}`} />
      <dl className={styles.facts}>
        <dt>Date and time</dt>
        <dd>{`${dayText(page.sitting.date)}, ${page.sitting.timeText}`}</dd>
        <dt>Room</dt>
        <dd>{[page.roomName, page.floor].filter(Boolean).join(', ')}</dd>
        <dt>Classes</dt>
        <dd>{page.classesText}</dd>
      </dl>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <caption className="sr-only">{`Students of ${page.roomName}`}</caption>
          <thead>
            <tr>
              {withSeat && <th scope="col">Seat</th>}
              <th scope="col">Roll</th>
              <th scope="col">Student</th>
              <th scope="col">Admission number</th>
              <th scope="col">Class</th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={`${r.admissionNo}-${r.seatNo ?? r.roll}`}>
                {withSeat && <td>{r.seatNo ?? ''}</td>}
                <td>{r.roll ?? ''}</td>
                <td>{r.name}</td>
                <td>{r.admissionNo}</td>
                <td>{r.divisionLabel || r.classLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.line}>{`Total: ${plural(page.total, 'student')}.`}</p>
      <p className={styles.line}>{page.invigilators.length > 0 ? `Invigilators: ${page.invigilators.join(', ')}.` : 'Invigilators: not assigned yet.'}</p>
      <Foot print={print} extra={planLine(page)} />
    </article>
  );
}

/** One page per room and sitting in large type: the room and the roll number ranges of each division. No student names and no admission numbers. */
export function DoorNoticeSheet({ print, page }: { print: SeatingPrintDto; page: SeatingPrintPageDto }) {
  return (
    <article className={`${styles.sheet} ${styles.door}`} aria-label={`Door notice of ${page.roomName}, ${dayText(page.sitting.date)}, ${page.sitting.timeText}`}>
      <p className={styles.doorSchool}>{print.school.name}</p>
      <h2 className={styles.doorExam}>{print.exam.name}</h2>
      <p className={styles.doorWhen}>{`${dayText(page.sitting.date)}, ${page.sitting.timeText}`}</p>
      <p className={styles.doorRoom}>{page.roomName}</p>
      {page.floor && <p className={styles.doorWhen}>{page.floor}</p>}
      <ul className={styles.doorRanges} aria-label={`Roll numbers in ${page.roomName}`}>
        {page.rollRanges.map((r) => (
          <li key={r.label}>{`${r.label}: roll ${r.ranges}`}</li>
        ))}
      </ul>
      {print.draftNote && <p className={styles.draft}>{print.draftNote}</p>}
    </article>
  );
}

/** The roster on A4: sittings with rooms and invigilators, the reserves, and the duty count per teacher. An unfilled duty says "Unfilled". */
export function RosterSheet({ roster, schoolName, printedBy, printedAt }: { roster: DutyRosterDto; schoolName: string; printedBy: string; printedAt: number }) {
  return (
    <article className={styles.sheet} aria-label={`Invigilation roster of ${roster.exam.name}`}>
      <header className={styles.head}>
        <Avatar name={schoolName || 'School'} size="lg" />
        <div className={styles.headText}>
          <p className={styles.school}>{schoolName}</p>
          <h2 className={styles.title}>Invigilation roster</h2>
          <p className={styles.line}>{`${roster.exam.name}, ${roster.exam.termName}, ${roster.exam.yearName}`}</p>
        </div>
      </header>
      {roster.sittings.length === 0 && <p className={styles.line}>{SEATING_TEXTS.noSittings}</p>}
      {roster.sittings.map((s) => (
        <section key={s.key} className={styles.rosterSitting} aria-label={`${dayText(s.date)}, ${s.timeText}`}>
          <h3 className={styles.rosterTitle}>{`${dayText(s.date)}, ${s.timeText}`}</h3>
          <p className={styles.line}>{s.classes.join(', ')}</p>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <caption className="sr-only">{`Rooms and invigilators, ${dayText(s.date)}`}</caption>
              <thead>
                <tr>
                  <th scope="col">Room</th>
                  <th scope="col">Classes</th>
                  <th scope="col">Invigilators</th>
                </tr>
              </thead>
              <tbody>
                {s.rooms.map((r) => (
                  <tr key={r.roomId}>
                    <td>{r.roomName}</td>
                    <td>{r.classesText}</td>
                    <td>
                      {r.duties
                        .filter((d) => d.status !== 'replaced')
                        .map((d) => (d.staffName ? d.staffName : SEATING_TEXTS.unfilledDuty))
                        .join(', ') || SEATING_TEXTS.unfilledDuty}
                    </td>
                  </tr>
                ))}
                {s.reserves.length > 0 && (
                  <tr>
                    <td>Reserve</td>
                    <td />
                    <td>{s.reserves.map((d) => (d.staffName ? d.staffName : SEATING_TEXTS.unfilledDuty)).join(', ')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {roster.counts.length > 0 && (
        <section className={styles.rosterSitting} aria-label="Duties per teacher">
          <h3 className={styles.rosterTitle}>Duties per teacher</h3>
          {roster.spreadText && <p className={styles.line}>{roster.spreadText}</p>}
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <caption className="sr-only">Duties per teacher</caption>
              <thead>
                <tr>
                  <th scope="col">Teacher</th>
                  <th scope="col">Designation</th>
                  <th scope="col">Duties</th>
                  <th scope="col">Days</th>
                </tr>
              </thead>
              <tbody>
                {roster.counts.map((c) => (
                  <tr key={c.staffId}>
                    <td>{c.name}</td>
                    <td>{c.designation}</td>
                    <td>{c.count}</td>
                    <td>{c.days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <footer className={styles.foot}>
        <p className={styles.line}>{`Printed by ${printedBy}, ${stampText(printedAt)}.`}</p>
      </footer>
    </article>
  );
}
