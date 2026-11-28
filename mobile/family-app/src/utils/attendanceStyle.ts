import type { DayStatus } from '@/redux/api/attendance/types';
import { Color, Tone } from '@/utils/Theme';
import type { DayLook } from '@/utils/types';

/** How each attendance day looks in the calendar. */
export const DAY_STYLE: Record<DayStatus, DayLook> = {
  present: { label: 'Present', background: Tone.success.soft, text: Tone.success.text, tone: 'success', icon: 'checkmark-circle-outline' },
  late: { label: 'Late', background: Tone.warning.soft, text: Tone.warning.text, tone: 'warning', icon: 'time-outline' },
  absent: { label: 'Absent', background: Tone.danger.soft, text: Tone.danger.text, tone: 'danger', icon: 'close-circle-outline' },
  holiday: { label: 'Holiday', background: Tone.info.soft, text: Tone.info.text, tone: 'info', icon: 'sunny-outline' },
  weekend: { label: 'Sunday', background: Color.transparent, text: Color.textMuted, tone: 'neutral', icon: 'moon-outline' },
  future: { label: 'Upcoming', background: Color.transparent, text: Color.textMuted, tone: 'neutral', icon: 'ellipse-outline' },
};
