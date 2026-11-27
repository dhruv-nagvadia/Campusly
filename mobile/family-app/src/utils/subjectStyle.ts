import type { SubjectStyle } from '@/utils/types';

const SUBJECTS: Record<string, SubjectStyle> = {
  English: { tone: 'info', icon: 'book-outline' },
  Maths: { tone: 'success', icon: 'calculator-outline' },
  Science: { tone: 'purple', icon: 'flask-outline' },
  Hindi: { tone: 'warning', icon: 'language-outline' },
  Gujarati: { tone: 'warning', icon: 'language-outline' },
};

export const subjectStyle = (subject: string): SubjectStyle => SUBJECTS[subject] ?? { tone: 'neutral', icon: 'book-outline' };
