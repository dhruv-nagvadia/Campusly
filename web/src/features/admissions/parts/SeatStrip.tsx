import type { SeatRowDto } from '@/api/dto/admissions';
import { Badge, ProgressBar } from '@/components/ui';
import { cn } from '@/lib/cn';
import styles from '../admissions.module.css';

/** "Seats": one tile per class with the numbers behind the free count. A class with no free seat says so. */
export function SeatStrip({ seats }: { seats: SeatRowDto[] }) {
  return (
    <div className={styles.seatGrid} role="list" aria-label="Seats by class">
      {seats.map((s) => {
        const taken = s.continuing + s.admitted + s.offersHeld;
        return (
          <div key={s.classKey} role="listitem" className={cn(styles.seatCard, s.free === 0 && styles.seatFull)}>
            <div className={styles.seatHead}>
              <strong>{s.classLabel}</strong>
              {s.free === 0 ? <Badge tone="danger">No seat</Badge> : <span className={styles.seatFree}>{s.free} free</span>}
            </div>
            <ProgressBar value={Math.min(taken, s.capacity)} max={Math.max(s.capacity, 1)} label={`${s.classLabel} seats taken`} tone={s.free === 0 ? 'accent' : 'success'} />
            <ul className={styles.seatParts}>
              <li>Capacity {s.capacity}</li>
              <li>Continuing {s.continuing}</li>
              <li>Admitted {s.admitted}</li>
              <li>Offers held {s.offersHeld}</li>
              {s.rteReserved > 0 && <li>RTE reserved free {s.rteReservedFree} of {s.rteReserved}</li>}
              {s.waitlisted > 0 && <li>Waitlisted {s.waitlisted}</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
