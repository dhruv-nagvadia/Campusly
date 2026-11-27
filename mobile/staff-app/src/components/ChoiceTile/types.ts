import type { IconName } from '@/utils/types';

export interface ChoiceTileProps {
  label: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}
