import { BehaviourLogTab } from '../parts/BehaviourLogTab';

/** Flow 14b-III, screen B20 at `/schools/:schoolId/diary/behaviour`: the same log without the Diary tab strip, for the class teacher who has no Diary overview. */
export function BehaviourLogPage() {
  return <BehaviourLogTab standalone />;
}
