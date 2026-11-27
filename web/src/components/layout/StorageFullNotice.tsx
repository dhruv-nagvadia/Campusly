import { Alert } from '@/components/ui';
import { useSaveFailing } from '@/lib/storageHealth';

/** Shown on every signed-in page while the demo database cannot be saved, so changes are not lost without a word. */
export function StorageFullNotice() {
  if (!useSaveFailing()) return null;
  return <Alert tone="warning">Changes in this demo are not being saved (browser storage is full).</Alert>;
}
