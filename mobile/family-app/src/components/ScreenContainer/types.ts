import type { ReactNode } from 'react';
import type { Edge } from 'react-native-safe-area-context';

export interface ScreenContainerProps {
  children: ReactNode;
  /** Wrap the content in a ScrollView (default true). */
  scroll?: boolean;
  /** Safe-area edges to pad. Screens under a header or tab bar usually need none. */
  edges?: Edge[];
}
