import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';

type Parsed = { success: true } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };

/**
 * A react-hook-form resolver that checks the form with a shared zod schema, so the form and the mock
 * server (later the real server) apply the same rules. `parse` builds the request from the form
 * values; `extra` adds checks that depend on more than the schema (for example "today or later").
 * The first message per field wins; a nested path ("ranges.1") is reported on its first part.
 */
export function resolverFor<V extends FieldValues>(parse: (values: V) => Parsed, extra?: (values: V) => Record<string, string>): Resolver<V> {
  return (values) => {
    const result = parse(values);
    const errors: Record<string, { type: string; message: string }> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        errors[key] ??= { type: 'validation', message: issue.message };
      }
    }
    for (const [key, message] of Object.entries(extra?.(values) ?? {})) errors[key] ??= { type: 'validation', message };
    return Object.keys(errors).length > 0 ? { values: {}, errors: errors as FieldErrors<V> } : { values, errors: {} };
  };
}
