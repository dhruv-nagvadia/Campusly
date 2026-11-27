import type { TextInputProps } from 'react-native';

export interface AppTextInputProps extends TextInputProps {
  label: string;
  error?: string | null;
  hint?: string;
  /** Text shown before the input, for example "+91". */
  prefix?: string;
}
