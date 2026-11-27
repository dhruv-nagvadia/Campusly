import type { ReactNode } from 'react';

import type { ToneName } from '@/utils/types';

export interface CardProps {
  children: ReactNode;
  /** Coloured bar on the left edge. */
  accent?: ToneName;
  /** Inner padding and gap (default true). Lists with dividers use false. */
  padded?: boolean;
  onPress?: () => void;
}
