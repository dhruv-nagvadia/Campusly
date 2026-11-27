import type { IconName, ToneName } from '@/utils/types';

export interface IconCircleProps {
  icon: IconName;
  tone?: ToneName;
  shape?: 'circle' | 'square';
  size?: 'md' | 'lg';
}
