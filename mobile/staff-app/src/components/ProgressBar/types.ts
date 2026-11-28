import type { ToneName } from '@/utils/types';

export interface ProgressBarProps {
  /** 0 to 1. */
  value: number;
  tone?: ToneName;
  height?: number;
}
