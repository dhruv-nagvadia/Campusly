import type { ResultSummary } from '@/redux/api/results/types';

export interface ResultCardProps {
  result: ResultSummary;
  onPress: () => void;
}
