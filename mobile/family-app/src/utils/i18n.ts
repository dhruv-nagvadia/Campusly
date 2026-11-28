import type { Language } from '@/redux/slices/ui/types';
import type { TabName } from '@/navigation/types';

/** Gujarati for the most visible words. The rest of the app follows when translations are ready. */
const TAB_LABELS: Record<Language, Record<TabName, string>> = {
  en: { Home: 'Home', Fees: 'Fees', Diary: 'Diary', Messages: 'Messages', Exams: 'Exams', Notices: 'Notices', Homework: 'Homework', More: 'More' },
  gu: { Home: 'હોમ', Fees: 'ફી', Diary: 'ડાયરી', Messages: 'સંદેશા', Exams: 'પરીક્ષા', Notices: 'સૂચના', Homework: 'ગૃહકાર્ય', More: 'વધુ' },
};

const GREETINGS: Record<Language, [string, string, string]> = {
  en: ['Good morning', 'Good afternoon', 'Good evening'],
  gu: ['સુપ્રભાત', 'શુભ બપોર', 'શુભ સાંજ'],
};

export const tabLabelIn = (language: Language, tab: TabName): string => TAB_LABELS[language][tab];

export const greetingIn = (language: Language, date: Date = new Date()): string => {
  const hour = date.getHours();
  return GREETINGS[language][hour < 12 ? 0 : hour < 17 ? 1 : 2];
};
