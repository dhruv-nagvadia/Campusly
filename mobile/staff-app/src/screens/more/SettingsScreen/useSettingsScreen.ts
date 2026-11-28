import { useToast } from '@/hooks/useToast';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import type { AlertKind, Language } from '@/redux/slices/ui/types';
import { alertToggled, languageChanged } from '@/redux/slices/ui/uiSlice';

import type { AlertOption, LanguageOption } from './types';

const LANGUAGES: LanguageOption[] = [
  { key: 'en', label: 'English', detail: 'English' },
  { key: 'gu', label: 'ગુજરાતી', detail: 'Gujarati' },
];

const ALERTS: AlertOption[] = [
  { key: 'approvals', label: 'Approvals', detail: 'New requests waiting for you' },
  { key: 'chat', label: 'Parent chat', detail: 'New messages from parents' },
  { key: 'notices', label: 'Staff notices', detail: 'Meetings, duties and circulars' },
  { key: 'attendance', label: 'Attendance', detail: 'Reminders to mark and punch in' },
  { key: 'collection', label: 'Fee collection', detail: 'Online payments and cash hand-over' },
];

export const useSettingsScreen = () => {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const language = useAppSelector((state) => state.ui.language);
  const alerts = useAppSelector((state) => state.ui.alerts);

  return {
    language,
    languages: LANGUAGES,
    alertOptions: ALERTS,
    alerts,
    onChangeLanguage: (next: Language) => {
      dispatch(languageChanged(next));
      toast(next === 'gu' ? 'ભાષા ગુજરાતી કરી. Tabs and greetings are now in Gujarati.' : 'Language set to English');
    },
    onToggleAlert: (key: AlertKind) => {
      dispatch(alertToggled(key));
    },
    onDownloadData: () => toast('We will email your data to the address the school has, within 7 days.', 'info'),
  };
};
