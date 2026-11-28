import type { ComponentProps } from 'react';
import type { Ionicons } from '@react-native-vector-icons/ionicons';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Meaning of a colour: used by pills, icon circles, stat cards and card accents. */
export type ToneName = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';

export interface ToneColors {
  /** Strong colour for icons, dots and accent bars. */
  solid: string;
  /** Text on a soft background. */
  text: string;
  /** Pill and icon-circle background. */
  soft: string;
  /** Very light card background. */
  faint: string;
  /** Border of a faint card. */
  border: string;
}

export interface SubjectStyle {
  tone: ToneName;
  icon: IconName;
}

/** A homework entry ready to show in a card. */
export interface HomeworkCardData {
  id: string;
  subject: string;
  subjectTone: ToneName;
  subjectIcon: IconName;
  title: string;
  details: string;
  dueLabel: string;
  dueTone: ToneName;
  footer: string;
  attachment: { name: string; sizeLabel: string } | null;
  done: boolean;
}



/** How a day looks in the attendance calendar. */
export interface DayLook {
  label: string;
  background: string;
  text: string;
  tone: ToneName;
  icon: IconName;
}

/** A stop drawn on the trip map. */
export interface TripMapStop {
  name: string;
  time: string;
  lat: number;
  lng: number;
  /** The family's own stop: shown with a home pin and a "Your stop" label. */
  isMyStop?: boolean;
}

/** Where the bus is on the map right now. */
export interface TripMapBus {
  /** [latitude, longitude] */
  point: [number, number];
  /** Index in the path of the last point the bus has passed. */
  pathIndex: number;
  /** Stops up to this index are drawn as passed. */
  doneUpTo: number;
}
