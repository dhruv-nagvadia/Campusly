import { ButtonLink, EmptyState } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';

interface NotFoundPageProps {
  /** Where "Go to home" leads. */
  home: string;
  /** True when shown on the plain auth layout (not signed in). */
  signedOut?: boolean;
}

/** Flow 1, screen 21: Page not found. The same text covers "missing" and "no access". */
export function NotFoundPage({ home, signedOut }: NotFoundPageProps) {
  useDocumentTitle('Page not found');
  return (
    <EmptyState mark="404" title="Page not found" actions={<ButtonLink to={home}>{signedOut ? 'Go to sign in' : 'Go to home'}</ButtonLink>}>
      This page does not exist, or you do not have access to it.
    </EmptyState>
  );
}
