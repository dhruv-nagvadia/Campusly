import { RefreshCw } from 'lucide-react';
import { errorMessage } from '@/api/dto/common';
import { useRunExamJobsMutation } from '@/api/endpoints/examSheet';
import { Button, useToast } from '@/components/ui';

/** "Run exam jobs now" (a1): the evening reminder, the late-send alert and the held WhatsApp and SMS copies, run once by hand. Running it twice does nothing the second time. */
export function RunJobsButton({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const [run, state] = useRunExamJobsMutation();
  const go = async () => {
    try {
      const res = await run({ schoolId }).unwrap();
      const duty = res.dutyReminders ?? 0;
      toast(duty > 0 ? `${res.message} ${duty} ${duty === 1 ? 'teacher' : 'teachers'} got the invigilation reminder.` : res.message);
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  return (
    <Button variant="secondary" iconLeft={<RefreshCw size={16} aria-hidden="true" />} loading={state.isLoading} onClick={() => void go()}>
      Run exam jobs now
    </Button>
  );
}
