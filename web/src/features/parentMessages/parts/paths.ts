/** Routes and shared sentences of the parent, student and public circular pages of Flow 14a-1. */

export const CIRCULARS_PATH = '/parent/circulars';
export const circularPath = (circularId: string): string => `${CIRCULARS_PATH}/${circularId}`;
export const NOTICES_PATH = '/student/notices';
export const noticePath = (circularId: string): string => `${NOTICES_PATH}/${circularId}`;

export const FILES_NOTE = 'Files open in the real app.';
