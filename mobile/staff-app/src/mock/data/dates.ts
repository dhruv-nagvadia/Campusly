const pad = (value: number) => String(value).padStart(2, '0');

/** Local date-time string without a zone: "2026-11-24T09:15:00". */
export const toLocalIso = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;

/** A date relative to today, so the demo diary and circulars always look current. */
export const daysFromNow = (days: number, hour = 0, minute = 0): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return toLocalIso(date);
};

/** A time a few hours before now. */
export const hoursAgo = (hours: number): string => toLocalIso(new Date(Date.now() - hours * 3_600_000));
