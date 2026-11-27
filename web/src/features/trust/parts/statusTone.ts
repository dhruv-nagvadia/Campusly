import type { BadgeTone } from '@/components/ui';
import type { DocumentStatus } from '@/domain/documents';

export const STATUS_TONE: Record<DocumentStatus, BadgeTone> = {
  missing: 'neutral',
  uploaded: 'info',
  in_review: 'warning',
  verified: 'success',
  needs_new_file: 'danger',
};
