import { TextField, type TextFieldProps } from './TextField';

type PhoneFieldProps = Omit<TextFieldProps, 'type' | 'prefixNode' | 'label'> & { label?: string };

/** Indian mobile input with the fixed +91 prefix. Value normalisation lives in lib/validation. */
export function PhoneField({ label = 'Mobile number', placeholder = '98250 41234', ...props }: PhoneFieldProps) {
  return <TextField autoComplete="tel-national" inputMode="numeric" {...props} label={label} placeholder={placeholder} type="tel" prefixNode="+91" />;
}
