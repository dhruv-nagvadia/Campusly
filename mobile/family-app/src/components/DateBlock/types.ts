import type { ToneName } from '@/utils/types';

export interface DateBlockProps {
  /** Local date-time string. */
  iso: string;
  tone?: ToneName;
}
