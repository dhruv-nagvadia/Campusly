/** Routes and shared sentences of the parent Diary of Flow 14b-I. */

export const DIARY_PATH = '/parent/diary';
export const diaryChildPath = (studentId: string): string => `${DIARY_PATH}?studentId=${encodeURIComponent(studentId)}`;

/** Flow 14b-II: the Notes tab and one note. */
export const NOTES_PATH = `${DIARY_PATH}/notes`;
export const notesChildPath = (studentId: string): string => `${NOTES_PATH}?studentId=${encodeURIComponent(studentId)}`;
export const notePath = (noteId: string): string => `${NOTES_PATH}/${encodeURIComponent(noteId)}`;

export const FILES_NOTE = 'Files open in the real app.';
export const NO_CHILD = 'No child is linked to this mobile number. Ask the school office.';
export const CHILD_NOT_FOUND = 'This child was not found.';
