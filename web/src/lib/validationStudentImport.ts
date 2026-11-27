import { z } from 'zod';
import { IMPORT_MAX_ROWS } from '@/domain/students';

/**
 * Flow 9 rules for the import wizard, history and photo upload (the same schemas on the screen and the mock server).
 * Row-by-row checks of a student file are in the mock server (`importService.ts`): they need the school's data.
 */

export const IMPORT_FILE_ERROR = 'Upload an Excel file (.xlsx) or a CSV file.';
export const IMPORT_TOO_MANY = `Use ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows or fewer. Split the file and upload it in parts.`;
export const IMPORT_NO_ROWS = 'The file has no rows.';
export const IMPORT_NO_HEADINGS = 'The first row must have the column headings.';

export const createDraftSchema = z.object({
  fileName: z.string().trim().min(1, 'Choose a file').max(200, 'The file name is too long'),
  headers: z.array(z.string()).min(1, IMPORT_NO_HEADINGS).max(100, 'The file has too many columns'),
  rows: z.array(z.array(z.string())),
});

export const mappingSchema = z.object({ mapping: z.record(z.string(), z.number().int().min(0).nullable()) });

export const consentSchema = z.object({ confirmed: z.boolean() });

export const fixCellSchema = z.object({ field: z.string().min(1), value: z.string().max(300, 'Use 300 characters or fewer') });

export const photoUploadSchema = z.object({
  zipName: z.string().trim().min(1, 'Choose a zip file').max(200),
  files: z
    .array(z.object({ name: z.string().min(1).max(300), size: z.number().int().min(0) }))
    .min(1, 'The zip has no photos')
    .max(IMPORT_MAX_ROWS, `Use ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} photos or fewer in one zip`),
  replaceExisting: z.boolean(),
});
