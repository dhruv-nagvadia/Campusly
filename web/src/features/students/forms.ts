import { isApiError } from '@/api/dto/common';
import { STUDENT_PHOTO_ERROR, STUDENT_PHOTO_MAX_BYTES } from '@/domain/students';

/** Field messages keyed by the field name; a nested field uses a dotted path such as "guardians.1.mobile". */
export type FormErrors = Record<string, string>;

interface Issue {
  path: PropertyKey[];
  message: string;
}

/** The first message per field from a failed zod parse. */
export function zodErrors(issues: Issue[]): FormErrors {
  const out: FormErrors = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || 'form';
    out[key] ??= issue.message;
  }
  return out;
}

/** The field messages the server sent, or null when the failure is not about fields. */
export function serverFields(e: unknown): FormErrors | null {
  const fields = isApiError(e) ? e.data.fields : undefined;
  return fields && Object.keys(fields).length > 0 ? fields : null;
}

/** Trimmed text, or undefined when empty (optional request fields). */
export const orUndefined = (v: string): string | undefined => (v.trim() === '' ? undefined : v.trim());

/** A photo must be a JPG or PNG up to 2 MB. */
export const photoFileOk = (name: string, size: number): string | null =>
  /\.(jpe?g|png)$/i.test(name) && size <= STUDENT_PHOTO_MAX_BYTES ? null : STUDENT_PHOTO_ERROR;

/** After a failed save, moves the keyboard to the first field with a message. */
export function focusFirstError(): void {
  setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
}
