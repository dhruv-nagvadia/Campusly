import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router-dom';

/**
 * A route whose page is loaded on first visit (its own JS file), so the first screen stays small.
 * `name` is the page's exported component; the import is checked by TypeScript.
 */
export function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K): Pick<RouteObject, 'lazy'> {
  return { lazy: async () => ({ Component: (await load())[name] }) };
}
