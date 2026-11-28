import type { Language } from '@/redux/slices/ui/types';
import type { TabName } from '@/navigation/types';

/** Gujarati for the most visible words. The rest of the app follows when translations are ready. */
const TAB_LABELS_GU: Partial<Record<TabName, string>> = {
  Home: 'હોમ',
  Approvals: 'મંજૂરી',
  StudentAttendance: 'હાજરી',
  Attendance: 'હાજરી',
  MyAttendance: 'હાજરી',
  Collection: 'વસૂલાત',
  Homework: 'ગૃહકાર્ય',
  ParentChat: 'ચેટ',
  CollectFees: 'ફી લો',
  Receipts: 'રસીદો',
  Trip: 'ટ્રીપ',
  Leave: 'રજા',
  Notices: 'સૂચના',
  More: 'વધુ',
};

const GREETINGS: Record<Language, [string, string, string]> = {
  en: ['Good morning', 'Good afternoon', 'Good evening'],
  gu: ['સુપ્રભાત', 'શુભ બપોર', 'શુભ સાંજ'],
};

export const tabLabelIn = (language: Language, tab: TabName, english: string): string =>
  language === 'gu' ? (TAB_LABELS_GU[tab] ?? english) : english;

export const greetingIn = (language: Language, date: Date = new Date()): string => {
  const hour = date.getHours();
  return GREETINGS[language][hour < 12 ? 0 : hour < 17 ? 1 : 2];
};
