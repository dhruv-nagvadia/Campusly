import type { HomeworkCardData } from '@/utils/types';

export interface HomeworkCardProps {
  item: HomeworkCardData;
  /** The done toggle is saving. */
  pending: boolean;
  onToggleDone: () => void;
  onPress: () => void;
  onOpenAttachment: () => void;
}
