import { Alert } from '@/components/ui';
import { VIEW_ONLY_BANNER } from '@/domain/access';
import { useTrust } from '../useTrust';

/** Shown at the top of every Trust screen for Approver and View only (US-02-09). */
export function ReadOnlyBanner() {
  const { caps } = useTrust();
  if (!caps.readOnly) return null;
  return <Alert tone="info">{VIEW_ONLY_BANNER}</Alert>;
}
