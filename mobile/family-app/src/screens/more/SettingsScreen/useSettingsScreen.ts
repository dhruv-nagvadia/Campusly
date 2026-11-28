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
  { key: 'fees', label: 'Fees', detail: 'Due dates, payments and receipts' },
  { key: 'homework', label: 'Homework and notes', detail: 'New homework and notes from teachers' },
  { key: 'bus', label: 'School bus', detail: 'When the bus is 5 minutes away' },
  { key: 'circulars', label: 'Circulars', detail: 'School notices and replies needed' },
  { key: 'results', label: 'Results', detail: 'When results are published' },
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
