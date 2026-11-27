import type { ToneName } from '@/utils/types';

export interface MarkOption<Key extends string> {
  key: Key;
  label: string;
  /** Colour when selected. */
  tone: ToneName;
  accessibilityLabel: string;
}

export interface MarkToggleProps<Key extends string> {
  options: MarkOption<Key>[];
  value: Key | null;
  onChange: (key: Key) => void;
  disabled?: boolean;
}
