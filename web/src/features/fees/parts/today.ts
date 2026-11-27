const IST_MS = 330 * 60_000;

/** The school calendar day (India time) of a moment, as YYYY-MM-DD: the same rule the server uses for "today". */
export const istDay = (at: number = Date.now()): string => new Date(at + IST_MS).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
