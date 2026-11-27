import type { MyLessonPlanDto } from '@/api/dto/lessonPlans';
import { Alert } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { planDay } from './planDraft';

/**
 * The status banner above the form (c11): what happened to the plan and what the teacher may do next. A plan with nothing to say (Not due yet,
 * a Draft before the due time is covered by its own line) draws nothing. The reason a form is read only is a separate line under the actions.
 */
export function LessonPlanBanner({ data }: { data: MyLessonPlanDto }) {
  const { plan, state, due, can } = data;
  if (state === 'returned') {
    const by = plan?.reviewedBy ? `${plan.reviewedBy}${plan.reviewerRole ? ` (${plan.reviewerRole})` : ''}` : 'Your reviewer';
    return (
      <Alert tone="warning" title="This plan was returned.">
        <p>
          {by} wrote{plan?.reviewedAt ? ` on ${formatDateTime(plan.reviewedAt)}` : ''}:
        </p>
        {plan?.remark && <blockquote>{plan.remark}</blockquote>}
        {can.edit && <p>Change the plan and send it again.</p>}
      </Alert>
    );
  }
  if (state === 'submitted') {
    return (
      <Alert tone="info" title="Sent to the coordinator.">
        Sent{plan?.submittedAt ? ` on ${formatDateTime(plan.submittedAt)}` : ''}, version {plan?.version ?? 1}.
        {can.edit ? ' You can still change it until it is reviewed.' : ''}
      </Alert>
    );
  }
  if (state === 'approved') {
    return (
      <Alert tone="success" title={plan?.reviewedBy ? `Approved by ${plan.reviewedBy}${plan.reviewedAt ? ` on ${formatDateTime(plan.reviewedAt)}` : ''}.` : 'This plan is approved.'}>
        {plan?.remark ?? undefined}
      </Alert>
    );
  }
  if (state === 'not_submitted') {
    return (
      <Alert tone="danger" title="This plan was not sent.">
        The due time has passed.{can.edit && due.endsOn ? ` You can still send this plan until ${planDay(due.endsOn)}.` : ''}
      </Alert>
    );
  }
  if (state === 'draft') {
    return (
      <Alert tone="info" title="This is a draft.">
        Only you can see it until you send it to the coordinator.
      </Alert>
    );
  }
  return null;
}
