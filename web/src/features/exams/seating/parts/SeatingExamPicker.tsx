import type { SeatingExamChoicesDto } from '@/api/dto/examSeating';
import { Select } from '@/components/ui';
import { dayText } from '../../sheet/sheetUi';
import styles from '../seating.module.css';

interface PickerProps {
  choices: SeatingExamChoicesDto;
  examId: string;
  onExam: (examId: string) => void;
  onYear: (yearId: string) => void;
}

/** "Half-yearly (Term 1, Mon 2 Nov to Fri 13 Nov)". */
const optionLabel = (e: SeatingExamChoicesDto['exams'][number]): string => {
  const when = e.first && e.last ? (e.first === e.last ? dayText(e.first) : `${dayText(e.first)} to ${dayText(e.last)}`) : null;
  return `${e.name} (${[e.termName, when].filter(Boolean).join(', ')})`;
};

/** The exam picker of a15, a16 and a18: the exams of the year that have sittings, and the year when the school has more than one. */
export function SeatingExamPicker({ choices, examId, onExam, onYear }: PickerProps) {
  return (
    <div className={styles.picker}>
      <Select label="Exam" value={examId} options={choices.exams.map((e) => ({ value: e.id, label: optionLabel(e) }))} onChange={(e) => onExam(e.target.value)} />
      {choices.years.length > 1 && <Select label="Year" value={choices.yearId} options={choices.years.map((y) => ({ value: y.id, label: y.name }))} onChange={(e) => onYear(e.target.value)} />}
    </div>
  );
}
