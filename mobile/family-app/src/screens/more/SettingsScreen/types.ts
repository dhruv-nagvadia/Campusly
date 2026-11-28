import type { AlertKind, Language } from '@/redux/slices/ui/types';

export interface LanguageOption {
  key: Language;
  label: string;
  detail: string;
}

export interface AlertOption {
  key: AlertKind;
  label: string;
  detail: string;
}
