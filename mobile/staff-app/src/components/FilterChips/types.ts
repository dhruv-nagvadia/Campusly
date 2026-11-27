export interface FilterChipOption<Key extends string> {
  key: Key;
  label: string;
  count?: number;
}

export interface FilterChipsProps<Key extends string> {
  options: FilterChipOption<Key>[];
  value: Key;
  onChange: (key: Key) => void;
}
