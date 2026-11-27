export interface SegmentOption<Key extends string> {
  key: Key;
  label: string;
  badge?: number;
}

export interface SegmentedControlProps<Key extends string> {
  options: SegmentOption<Key>[];
  value: Key;
  onChange: (key: Key) => void;
}
