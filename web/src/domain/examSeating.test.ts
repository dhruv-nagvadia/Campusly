import { describe, expect, it } from 'vitest';
import {
  buildPlan,
  classesShort,
  compareDutyPick,
  DUTY_CONFLICT_CODES,
  DUTY_CONFLICT_SEVERITY,
  dutyWhenText,
  dutyWhereText,
  groupSittings,
  joinAnd,
  mixLimitOf,
  orderStudents,
  pickFairest,
  rollRanges,
  roomMixCount,
  rowSeats,
  SEATING_ERRORS,
  SEATING_TEXTS,
  seatPosition,
  seatTextOf,
  sittingIsOver,
  sittingKeyOf,
  SITTING_KEY_PATTERN,
  spreadOf,
  timesOverlap,
  type PlanStudent,
} from './examSeating';

/** Flow 15a-3: the pure rules of seating and invigilation (sittings, seats, the room fill, roll ranges, the fair spread, the texts). */

const p = (paperId: string, classId: string, date: string, start: string, end: string) => ({ paperId, classId, date, start, end });

const student = (id: string, classId: string, division: string, roll: number, classRank = classId === 'c9' ? 9 : 10): PlanStudent => ({ id, classId, divisionId: `${classId}-${division}`, classRank, divisionName: division, roll, name: id });
const classOf = (classId: string, n: number, division = 'A'): PlanStudent[] => Array.from({ length: n }, (_, i) => student(`${classId}${division}${i + 1}`, classId, division, i + 1));

describe('15a-3 sittings (SE1)', () => {
  it('keys a sitting by date and the start of the earliest paper', () => {
    expect(sittingKeyOf('2026-11-02', '09:00')).toBe('2026-11-02_0900');
    expect(SITTING_KEY_PATTERN.test(sittingKeyOf('2026-11-02', '09:00'))).toBe(true);
    expect(SITTING_KEY_PATTERN.test('2026-11-02_9000')).toBe(false);
  });

  it('puts papers of the same time of two classes in one sitting', () => {
    const g = groupSittings([p('a', 'c9', '2026-11-04', '09:00', '12:00'), p('b', 'c10', '2026-11-04', '09:00', '12:00'), p('c', 'c9', '2026-11-05', '09:00', '12:00')]);
    expect(g.map((s) => s.key)).toEqual(['2026-11-04_0900', '2026-11-05_0900']);
    expect(g[0]?.paperIds).toEqual(['a', 'b']);
    expect(g[0]?.classIds).toEqual(['c9', 'c10']);
  });

  it('joins a chain of overlapping times and separates papers that only touch', () => {
    const g = groupSittings([p('a', 'c9', '2026-11-04', '09:00', '11:00'), p('b', 'c10', '2026-11-04', '10:30', '12:30'), p('c', 'c9', '2026-11-04', '12:00', '13:00'), p('d', 'c9', '2026-11-04', '13:00', '15:00')]);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ key: '2026-11-04_0900', start: '09:00', end: '13:00', paperIds: ['a', 'b', 'c'] });
    expect(g[1]).toMatchObject({ key: '2026-11-04_1300', start: '13:00', end: '15:00' });
  });

  it('keeps two dates apart and sorts earliest first', () => {
    const g = groupSittings([p('b', 'c9', '2026-11-05', '09:00', '12:00'), p('a', 'c9', '2026-11-04', '13:00', '15:00'), p('c', 'c9', '2026-11-04', '09:00', '12:00')]);
    expect(g.map((s) => s.key)).toEqual(['2026-11-04_0900', '2026-11-04_1300', '2026-11-05_0900']);
  });

  it('does not change its input', () => {
    const input = [p('b', 'c9', '2026-11-05', '09:00', '12:00'), p('a', 'c9', '2026-11-04', '09:00', '12:00')];
    groupSittings(input);
    expect(input[0]?.paperId).toBe('b');
  });

  it('tells when time ranges overlap', () => {
    expect(timesOverlap('09:00', '12:00', '11:00', '13:00')).toBe(true);
    expect(timesOverlap('09:00', '12:00', '12:00', '14:00')).toBe(false);
    expect(timesOverlap('09:00', '12:00', '09:00', '12:00')).toBe(true);
  });

  it('is over when the date passed, or today after its end', () => {
    const now = { date: '2026-11-04', time: '12:00' };
    expect(sittingIsOver('2026-11-03', '23:00', now)).toBe(true);
    expect(sittingIsOver('2026-11-04', '12:00', now)).toBe(true);
    expect(sittingIsOver('2026-11-04', '12:01', now)).toBe(false);
    expect(sittingIsOver('2026-11-05', '09:00', now)).toBe(false);
  });
});

describe('15a-3 seats (SE5)', () => {
  it('numbers seats row by row, six to a row', () => {
    expect(seatPosition(1)).toEqual({ row: 1, col: 1 });
    expect(seatPosition(6)).toEqual({ row: 1, col: 6 });
    expect(seatPosition(7)).toEqual({ row: 2, col: 1 });
    expect(seatPosition(23)).toEqual({ row: 4, col: 5 });
    expect(seatPosition(10, 5)).toEqual({ row: 2, col: 5 });
  });

  it('gives each class its rows in alternate rows', () => {
    expect(rowSeats(18, 2, 0)).toEqual([1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17, 18]);
    expect(rowSeats(18, 2, 1)).toEqual([7, 8, 9, 10, 11, 12]);
    expect(rowSeats(18, 3, 2)).toEqual([13, 14, 15, 16, 17, 18]);
  });

  it('writes the seat text with the seat or the room alone', () => {
    expect(seatTextOf('Room 7-B', 23)).toBe('Room 7-B, seat 23');
    expect(seatTextOf('Room 7-B', null)).toBe('Room 7-B');
  });

  it('counts classes, or divisions in own classroom mode', () => {
    const m = [
      { classId: 'c9', divisionId: 'c9-A' },
      { classId: 'c9', divisionId: 'c9-B' },
      { classId: 'c10', divisionId: 'c10-A' },
    ];
    expect(roomMixCount('two_classes', m)).toBe(2);
    expect(roomMixCount('own_classroom', m)).toBe(3);
    expect(mixLimitOf('two_classes')).toBe(2);
    expect(mixLimitOf('three_classes')).toBe(3);
    expect(mixLimitOf('own_classroom')).toBe(1);
  });
});

describe('15a-3 roll ranges (SE12)', () => {
  it('compresses consecutive rolls', () => {
    expect(rollRanges([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 25, 26, 27])).toBe('1 to 12, 25 to 27');
  });
  it('keeps single rolls, sorts, removes repeats and skips missing rolls', () => {
    expect(rollRanges([7, 3, 3, 9, null, undefined])).toBe('3, 7, 9');
    expect(rollRanges([5, 6])).toBe('5 to 6');
    expect(rollRanges([])).toBe('');
    expect(rollRanges([null])).toBe('');
  });
});

describe('15a-3 the room fill (SE4 to SE7)', () => {
  const rooms = (...caps: number[]) => caps.map((c, i) => ({ id: `r${i + 1}`, capacity: c, homeOf: [] as string[] }));
  const seatOf = (res: ReturnType<typeof buildPlan>, studentId: string): { room: string; seat: number | null } | null => {
    for (const r of res.rooms) {
      const hit = r.seats.find(([id]) => id === studentId);
      if (hit) return { room: r.roomId, seat: hit[1] };
    }
    return null;
  };

  it('puts one class in seat order', () => {
    const res = buildPlan({ students: classOf('c9', 10), rooms: rooms(12), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(res.unplaced).toEqual([]);
    expect(res.rooms).toHaveLength(1);
    expect(res.rooms[0]?.seats.map(([, n]) => n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('never alternates rows for a sitting with one class', () => {
    const res = buildPlan({ students: classOf('c9', 14), rooms: rooms(12, 12), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(res.rooms.map((r) => r.seats.length)).toEqual([12, 2]);
    expect(res.rooms[0]?.seats.map(([, n]) => n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('puts two classes in alternate rows', () => {
    const res = buildPlan({ students: [...classOf('c9', 12), ...classOf('c10', 12)], rooms: rooms(24), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(res.unplaced).toEqual([]);
    for (let i = 1; i <= 12; i++) {
      const a = seatOf(res, `c9A${i}`)?.seat as number;
      const b = seatOf(res, `c10A${i}`)?.seat as number;
      expect(seatPosition(a).row % 2).toBe(1);
      expect(seatPosition(b).row % 2).toBe(0);
    }
    expect(seatOf(res, 'c9A1')?.seat).toBe(1);
    expect(seatOf(res, 'c9A7')?.seat).toBe(13);
    expect(seatOf(res, 'c10A1')?.seat).toBe(7);
  });

  it('lets the other class continue in free rows when one class runs out', () => {
    const res = buildPlan({ students: [...classOf('c9', 3), ...classOf('c10', 14)], rooms: rooms(18), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(res.unplaced).toEqual([]);
    expect(res.rooms[0]?.seats).toHaveLength(17);
    // class 10 uses its own rows first, then the free seats
    expect(seatOf(res, 'c10A1')?.seat).toBe(7);
    expect(seatOf(res, 'c10A6')?.seat).toBe(12);
    expect(seatOf(res, 'c10A7')?.seat).toBe(4);
    const seats = res.rooms[0]?.seats.map(([, n]) => n) as number[];
    expect(new Set(seats).size).toBe(seats.length);
  });

  it('never holds more students than the capacity and fills rooms in order', () => {
    const res = buildPlan({ students: [...classOf('c9', 40), ...classOf('c10', 40)], rooms: rooms(45, 45, 45), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(res.unplaced).toEqual([]);
    expect(res.rooms.map((r) => r.roomId)).toEqual(['r1', 'r2']);
    expect(res.rooms[0]?.seats).toHaveLength(45);
    expect(res.rooms[1]?.seats).toHaveLength(35);
    const all = res.rooms.flatMap((r) => r.seats.map(([id]) => id));
    expect(new Set(all).size).toBe(80);
    for (const r of res.rooms) expect(Math.max(...r.seats.map(([, n]) => n as number))).toBeLessThanOrEqual(45);
  });

  it('keeps at most two classes in a room and reports the students left when the rooms are too small', () => {
    const students = [...classOf('c9', 10), ...classOf('c10', 10), ...classOf('c11', 10)].map((s) => (s.classId === 'c11' ? { ...s, classRank: 11 } : s));
    const two = buildPlan({ students, rooms: rooms(45), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(two.rooms[0]?.seats).toHaveLength(20);
    expect(two.unplaced).toHaveLength(10);
    const three = buildPlan({ students, rooms: rooms(45), mixMode: 'three_classes', seatMode: 'seat_number' });
    expect(three.unplaced).toEqual([]);
    expect(three.rooms[0]?.seats).toHaveLength(30);
    // rows rotate A, B, C
    expect(seatPosition(seatOf(three, 'c11A1')?.seat as number).row).toBe(3);
  });

  it('reports the students who find no seat', () => {
    const res = buildPlan({ students: classOf('c9', 30), rooms: rooms(12, 12), mixMode: 'two_classes', seatMode: 'seat_number' });
    expect(res.unplaced).toHaveLength(6);
    expect(res.unplaced[0]).toBe('c9A25');
  });

  it('gives no seat number in room only mode and orders by class, division, roll', () => {
    const res = buildPlan({ students: [...classOf('c9', 5), ...classOf('c10', 5)], rooms: rooms(20), mixMode: 'two_classes', seatMode: 'room_only' });
    expect(res.rooms[0]?.seats.every(([, n]) => n === null)).toBe(true);
    expect(res.rooms[0]?.seats.map(([id]) => id)).toEqual(['c9A1', 'c9A2', 'c9A3', 'c9A4', 'c9A5', 'c10A1', 'c10A2', 'c10A3', 'c10A4', 'c10A5']);
  });

  it('seats each division in its own room in own classroom mode', () => {
    const students = [...classOf('c9', 20, 'A'), ...classOf('c9', 20, 'B')];
    const res = buildPlan({
      students,
      rooms: [
        { id: 'rA', capacity: 30, homeOf: ['c9-A'] },
        { id: 'rB', capacity: 30, homeOf: ['c9-B'] },
        { id: 'rX', capacity: 30, homeOf: [] },
      ],
      mixMode: 'own_classroom',
      seatMode: 'seat_number',
    });
    expect(res.rooms.map((r) => r.roomId)).toEqual(['rA', 'rB']);
    expect(res.rooms[0]?.seats.every(([id]) => id.startsWith('c9A'))).toBe(true);
    expect(res.rooms[1]?.seats.every(([id]) => id.startsWith('c9B'))).toBe(true);
    expect(res.overflow).toEqual([]);
  });

  it('sends the extra students of a bigger division to one other room', () => {
    const res = buildPlan({
      students: classOf('c9', 46, 'A'),
      rooms: [
        { id: 'rA', capacity: 40, homeOf: ['c9-A'] },
        { id: 'rX', capacity: 30, homeOf: [] },
      ],
      mixMode: 'own_classroom',
      seatMode: 'seat_number',
    });
    expect(res.rooms.map((r) => r.seats.length)).toEqual([40, 6]);
    expect(res.overflow).toEqual([{ divisionId: 'c9-A', count: 6, roomId: 'rX' }]);
    expect(res.unplaced).toEqual([]);
  });

  it('gives a division without a usable room the next free classroom and does not take another division home', () => {
    const res = buildPlan({
      students: [...classOf('c9', 10, 'A'), ...classOf('c9', 10, 'B'), ...classOf('c9', 10, 'C')],
      rooms: [
        { id: 'rB', capacity: 30, homeOf: ['c9-B'] },
        { id: 'rC', capacity: 30, homeOf: ['c9-C'] },
        { id: 'rX', capacity: 30, homeOf: [] },
      ],
      mixMode: 'own_classroom',
      seatMode: 'seat_number',
    });
    expect(res.rooms.map((r) => r.roomId)).toEqual(['rB', 'rC', 'rX']);
    expect(res.rooms[2]?.seats[0]?.[0]).toBe('c9A1');
  });

  it('is the same plan every time', () => {
    const input = { students: [...classOf('c10', 20), ...classOf('c9', 20)], rooms: rooms(30, 30), mixMode: 'two_classes' as const, seatMode: 'seat_number' as const };
    expect(buildPlan(input)).toEqual(buildPlan({ ...input, students: [...input.students].reverse() }));
  });

  it('orders students by class, division, roll, then name', () => {
    const list = orderStudents([student('x', 'c10', 'A', 1), student('y', 'c9', 'B', 1), student('z', 'c9', 'A', 2), student('w', 'c9', 'A', 1)]);
    expect(list.map((s) => s.id)).toEqual(['w', 'z', 'y', 'x']);
  });
});

describe('15a-3 the fair spread of duties (DU5)', () => {
  it('picks the fewest duties in the exam, then that day, then the name', () => {
    const c = [
      { staffId: 's1', name: 'Zara', inExam: 2, thatDay: 0 },
      { staffId: 's2', name: 'Bela', inExam: 1, thatDay: 1 },
      { staffId: 's3', name: 'Amit', inExam: 1, thatDay: 1 },
      { staffId: 's4', name: 'Chirag', inExam: 1, thatDay: 0 },
    ];
    expect(pickFairest(c)?.staffId).toBe('s4');
    expect(pickFairest(c.filter((v) => v.staffId !== 's4'))?.staffId).toBe('s3');
    expect(pickFairest([])).toBeNull();
    expect(compareDutyPick(c[0] as never, c[1] as never)).toBeGreaterThan(0);
  });

  it('keeps the highest and lowest count one apart when everybody is free', () => {
    const people = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ staffId: n, name: n, inExam: 0, thatDay: 0 }));
    for (let slot = 0; slot < 13; slot++) {
      const pick = pickFairest(people) as (typeof people)[number];
      pick.inExam += 1;
      pick.thatDay += slot % 2;
    }
    const s = spreadOf(people.map((v) => v.inExam));
    expect(s.max - s.min).toBeLessThanOrEqual(1);
    expect(s.max).toBe(3);
    expect(s.min).toBe(2);
  });

  it('has a spread of 0 for nobody', () => {
    expect(spreadOf([])).toEqual({ min: 0, max: 0 });
    expect(spreadOf([3, 1, 2])).toEqual({ min: 1, max: 3 });
  });
});

describe('15a-3 texts and tables', () => {
  it('joins words and class labels', () => {
    expect(joinAnd(['Class 7'])).toBe('Class 7');
    expect(joinAnd(['Class 7', 'Class 9'])).toBe('Class 7 and Class 9');
    expect(joinAnd(['A', 'B', 'C'])).toBe('A, B and C');
    expect(classesShort(['Class 7', 'Class 9'])).toBe('Classes 7 and 9');
    expect(classesShort(['Class 7'])).toBe('Class 7');
    expect(classesShort(['Nursery', 'Class 1'])).toBe('Nursery and Class 1');
  });

  it('writes the notices of a duty', () => {
    expect(dutyWhenText('2026-11-02', '09:00', '12:00')).toBe('2 Nov, 09:00 to 12:00');
    expect(SEATING_TEXTS.dutyMessage(dutyWhenText('2026-11-02', '09:00', '12:00'), 'Room 7-B', classesShort(['Class 7', 'Class 9']))).toBe('Invigilation: 2 Nov, 09:00 to 12:00, Room 7-B, Classes 7 and 9.');
    expect(dutyWhereText('2026-11-02', '09:00', 'Room 7-B')).toBe('Mon 2 Nov, 09:00, Room 7-B');
    expect(dutyWhereText('2026-11-02', '09:00', null)).toBe('Mon 2 Nov, 09:00');
  });

  it('has a status and a sentence for every error code', () => {
    for (const [code, e] of Object.entries(SEATING_ERRORS)) {
      expect(e.status, code).toBeGreaterThanOrEqual(400);
      expect(e.message.length, code).toBeGreaterThan(5);
    }
  });

  it('has a severity for every duty conflict', () => {
    for (const c of DUTY_CONFLICT_CODES) expect(['warning', 'error']).toContain(DUTY_CONFLICT_SEVERITY[c]);
  });
});
