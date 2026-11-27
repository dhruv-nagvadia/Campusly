import type { HolidayType } from './academic';

/**
 * The Gujarat holiday list the Platform team publishes (brief 3b, Platform console owns it later).
 * Fixed-date days repeat every year; festival dates move, so they are listed per calendar year.
 * **Starter list. Confirm before launch**: the dates were collected from public calendars and
 * every school still adds or removes its own. The list is published until `TEMPLATE_PUBLISHED_UNTIL`.
 */

export interface TemplateHoliday {
  date: string;
  name: string;
  type: HolidayType;
}

export const TEMPLATE_PUBLISHED_UNTIL = '2027-03-31';

const FIXED: { md: string; name: string; type: HolidayType }[] = [
  { md: '01-14', name: 'Uttarayan (Makar Sankranti)', type: 'state' },
  { md: '01-26', name: 'Republic Day', type: 'national' },
  { md: '04-14', name: 'Dr. Ambedkar Jayanti', type: 'national' },
  { md: '05-01', name: 'Gujarat Foundation Day', type: 'state' },
  { md: '08-15', name: 'Independence Day', type: 'national' },
  { md: '10-02', name: 'Gandhi Jayanti', type: 'national' },
  { md: '12-25', name: 'Christmas', type: 'national' },
];

const MOVABLE: Record<number, { md: string; name: string; type: HolidayType }[]> = {
  2025: [
    { md: '07-06', name: 'Muharram', type: 'national' },
    { md: '08-09', name: 'Raksha Bandhan', type: 'state' },
    { md: '08-16', name: 'Janmashtami', type: 'state' },
    { md: '08-27', name: 'Ganesh Chaturthi', type: 'state' },
    { md: '10-20', name: 'Diwali', type: 'national' },
    { md: '10-22', name: 'Gujarati New Year (Bestu Varas)', type: 'state' },
    { md: '10-23', name: 'Bhai Bij', type: 'state' },
  ],
  2026: [
    { md: '02-15', name: 'Maha Shivaratri', type: 'national' },
    { md: '03-04', name: 'Holi (Dhuleti)', type: 'national' },
    { md: '03-21', name: 'Eid-ul-Fitr', type: 'national' },
    { md: '03-26', name: 'Ram Navami', type: 'national' },
    { md: '03-31', name: 'Mahavir Jayanti', type: 'national' },
    { md: '04-03', name: 'Good Friday', type: 'national' },
    { md: '05-27', name: 'Eid-ul-Adha (Bakri Eid)', type: 'national' },
    { md: '06-26', name: 'Muharram', type: 'national' },
    { md: '08-28', name: 'Raksha Bandhan', type: 'state' },
    { md: '09-04', name: 'Janmashtami', type: 'state' },
    { md: '09-14', name: 'Ganesh Chaturthi', type: 'state' },
    { md: '10-20', name: 'Dussehra', type: 'national' },
    { md: '11-08', name: 'Diwali', type: 'national' },
    { md: '11-09', name: 'Gujarati New Year (Bestu Varas)', type: 'state' },
    { md: '11-11', name: 'Bhai Bij', type: 'state' },
  ],
  2027: [
    { md: '03-06', name: 'Maha Shivaratri', type: 'national' },
    { md: '03-10', name: 'Eid-ul-Fitr', type: 'national' },
    { md: '03-22', name: 'Holi (Dhuleti)', type: 'national' },
    { md: '03-26', name: 'Good Friday', type: 'national' },
  ],
};

/** Holidays of the list that fall from `from` to `to`, by date. */
export function templateHolidays(from: string, to: string): TemplateHoliday[] {
  const out: TemplateHoliday[] = [];
  const a = Number(from.slice(0, 4));
  const b = Number(to.slice(0, 4));
  for (let y = a; y <= b; y++) {
    for (const h of [...FIXED, ...(MOVABLE[y] ?? [])]) {
      const date = `${y}-${h.md}`;
      if (date >= from && date <= to) out.push({ date, name: h.name, type: h.type });
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}

/** True when the list covers every date of the range (the festival dates after it are not published yet). */
export const templateCovers = (to: string): boolean => to <= TEMPLATE_PUBLISHED_UNTIL;
