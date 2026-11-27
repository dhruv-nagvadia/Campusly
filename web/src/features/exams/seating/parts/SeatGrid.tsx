import { useRef, useState, type KeyboardEvent } from 'react';
import type { PlanRoomDto, SeatDto } from '@/api/dto/examSeating';
import { SEATS_PER_ROW } from '@/domain/examSeating';
import { CLASS_TINTS } from '../seatingUi';
import styles from '../seating.module.css';

interface Props {
  room: PlanRoomDto;
  /** The tint index of each class of the plan. */
  tintOf: (classId: string) => number;
  seatsPerRow?: number;
  /** A person who may move students: the seats are buttons. Anyone else sees the grid as plain text. */
  interactive: boolean;
  onSeat: (seat: SeatDto | null, seatNo: number) => void;
}

const seatLabel = (n: number, s: SeatDto | undefined): string => {
  if (!s || s.left) return `Seat ${n}, free${s?.left ? ', the student left' : ''}`;
  return `Seat ${n}, ${s.name || 'a student'}, ${s.divisionLabel}${s.roll !== null ? `, roll ${s.roll}` : ''}`;
};

/**
 * The seats of one room, numbered row by row (six to a row). A class shows as its division label and a tint, never by colour alone. Arrow keys move
 * between seats; Enter or Space on a seat opens "Move a student" for a person who may move students.
 */
export function SeatGrid({ room, tintOf, seatsPerRow = SEATS_PER_ROW, interactive, onSeat }: Props) {
  const bySeat = new Map<number, SeatDto>();
  for (const s of room.seats) if (s.seatNo !== null) bySeat.set(s.seatNo, s);
  const [focus, setFocus] = useState(1);
  const refs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const seats = Array.from({ length: room.capacity }, (_, i) => i + 1);

  const key = (e: KeyboardEvent, n: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? seatsPerRow : e.key === 'ArrowUp' ? -seatsPerRow : 0;
    const target = e.key === 'Home' ? 1 : e.key === 'End' ? room.capacity : n + step;
    if (target === n || target < 1 || target > room.capacity) return;
    e.preventDefault();
    setFocus(target);
    refs.current.get(target)?.focus();
  };

  return (
    <div className={styles.seatGrid} role="group" aria-label={`Seats of ${room.name}`}>
      {seats.map((n) => {
        const s = bySeat.get(n);
        const taken = !!s && !s.left;
        const cls = taken ? `${styles.seat} ${styles[`tint${tintOf(s.classId) % CLASS_TINTS}`] ?? ''}` : `${styles.seat} ${styles.seatFree}`;
        const body = (
          <>
            <span className={styles.seatNo}>{n}</span>
            <span className={styles.seatWho}>{taken ? `${s.divisionLabel} ${s.roll ?? ''}` : 'Free'}</span>
          </>
        );
        if (!interactive) {
          return (
            <span key={n} className={cls} title={taken ? s.name : undefined} aria-label={seatLabel(n, s)} role="img">
              {body}
            </span>
          );
        }
        return (
          <button
            key={n}
            type="button"
            ref={(el) => {
              if (el) refs.current.set(n, el);
              else refs.current.delete(n);
            }}
            className={cls}
            title={taken ? s.name : undefined}
            aria-label={seatLabel(n, s)}
            tabIndex={n === focus ? 0 : -1}
            onFocus={() => setFocus(n)}
            onKeyDown={(e) => key(e, n)}
            onClick={() => onSeat(taken ? s : null, n)}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
}
