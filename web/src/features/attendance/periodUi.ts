/** Flow 13f: links between the period screens and from the daily screens. */

/** My periods (F2) for a school, optionally on a date. */
export const periodsPath = (schoolId: string, date?: string): string =>
  `/schools/${schoolId}/attendance/periods${date ? `?date=${date}` : ''}`;

/** The register of one period (F3). */
export const periodPath = (
  schoolId: string,
  divisionId: string,
  slot: string,
  date: string,
): string => `/schools/${schoolId}/attendance/periods/${divisionId}/${slot}?date=${date}`;
