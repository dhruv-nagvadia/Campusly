import type { ToneName } from '@/utils/types';

export interface Toast {
  id: number;
  message: string;
  tone: ToneName;
}

export type Language = 'en' | 'gu';

export type AlertKind = 'approvals' | 'chat' | 'notices' | 'attendance' | 'collection';

export interface UiState {
  toast: Toast | null;
  language: Language;
  alerts: Record<AlertKind, boolean>;
}

export interface ShowToastPayload {
  message: string;
  tone?: ToneName;
}
