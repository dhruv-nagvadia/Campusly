export interface RemarkModalProps {
  visible: boolean;
  title: string;
  /** One line under the title, for example the request being returned. */
  subtitle?: string;
  confirmLabel: string;
  minLength: number;
  maxLength: number;
  loading?: boolean;
  /** Server error to show under the field. */
  error?: string | null;
  onConfirm: (remark: string) => void;
  onCancel: () => void;
}
