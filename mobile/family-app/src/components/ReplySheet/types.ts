export interface ReplySheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  placeholder: string;
  submitLabel: string;
  minLength?: number;
  maxLength?: number;
  sending: boolean;
  onSubmit: (text: string) => void;
  onClose: () => void;
}
