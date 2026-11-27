import { RotateCw } from 'lucide-react';
import type { AudienceChoiceDto, AudienceOptionsDto, AudienceType, CircularChannel } from '@/api/dto/communication';
import { useGetAudienceCountQuery } from '@/api/endpoints/communication';
import { Alert, Button, Checkbox, Radio, Skeleton } from '@/components/ui';
import { MSG } from '@/domain/communication';
import styles from '../circularCompose.module.css';

export const AUDIENCE_LABEL: Record<AudienceType, string> = { school: 'All parents', class: 'A class', division: 'A division', staff: 'All staff', route: 'A bus route' };

const NUMBER = new Intl.NumberFormat('en-IN');
const plural = (n: number, one: string, many: string): string => `${NUMBER.format(n)} ${n === 1 ? one : many}`;

interface PickerProps {
  options: AudienceOptionsDto;
  type: AudienceType | '';
  ids: string[];
  error?: string | undefined;
  onType: (t: AudienceType) => void;
  onIds: (ids: string[]) => void;
}

/** "Send to": the audience types the server allows and, for a class or a division, the choices to tick. */
export function CircularAudiencePicker({ options, type, ids, error, onType, onIds }: PickerProps) {
  // Route is in the contract for transport (Phase 44) and is never offered.
  const types = options.types.filter((t) => t !== 'route');
  const choices: AudienceChoiceDto[] = type === 'class' ? options.classes : type === 'division' ? options.divisions : [];
  const toggle = (id: string, on: boolean) => onIds(on ? [...ids, id] : ids.filter((x) => x !== id));
  const noun = type === 'class' ? 'classes' : 'divisions';

  return (
    <fieldset className={styles.group} aria-describedby={error ? 'audience-error' : undefined}>
      <legend className={styles.legend}>Send to</legend>
      {options.scopeLine && <p className={styles.small}>{options.scopeLine}</p>}
      <div className={styles.choices} role="radiogroup" aria-label="Who gets this circular">
        {types.map((t) => (
          <Radio key={t} name="audience-type" label={AUDIENCE_LABEL[t]} checked={type === t} onChange={() => onType(t)} />
        ))}
      </div>
      {choices.length > 0 && (
        <div className={styles.choices} role="group" aria-label={`Choose the ${noun}`}>
          {choices.map((c) => (
            <Checkbox key={c.id} label={c.label} {...(c.hint ? { helper: c.hint } : {})} checked={ids.includes(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
          ))}
        </div>
      )}
      {(type === 'class' || type === 'division') && choices.length === 0 && <p className={styles.small}>{`No ${noun} to choose from.`}</p>}
      {error && (
        <p id="audience-error" role="alert" className={styles.fieldError}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The server count of the chosen audience (asked again when the audience or the channels change). */
export function useAudienceCount(schoolId: string, type: AudienceType | '', ids: string[], channels: CircularChannel[]) {
  const needsIds = type === 'class' || type === 'division';
  const skip = type === '' || (needsIds && ids.length === 0);
  const q = useGetAudienceCountQuery({ schoolId, type: type || 'school', ids, channels: [...channels].sort() }, { skip });
  const data = skip ? undefined : q.data;
  const empty = !!data && (type === 'staff' ? data.staff === 0 : data.families === 0);
  return { skip, data, empty, isFetching: q.isFetching, error: skip ? undefined : q.error, refetch: q.refetch };
}

interface CountProps {
  count: ReturnType<typeof useAudienceCount>;
  type: AudienceType | '';
  channels: CircularChannel[];
}

/** The live count under the audience: families, guardians, the largest number of paid messages and the balance. */
export function CircularAudienceCount({ count, type, channels }: CountProps) {
  const { skip, data, empty, isFetching, error, refetch } = count;
  if (skip) return null;
  if (error && !data) {
    return (
      <Alert
        tone="danger"
        title="We could not count the audience."
        action={
          <Button size="sm" variant="secondary" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        Check your connection and try again.
      </Alert>
    );
  }
  if (!data) return <Skeleton lines={2} />;

  const staff = type === 'staff';
  const paid = channels.includes('whatsapp') || channels.includes('sms');
  return (
    <div className={styles.count} aria-live="polite" aria-busy={isFetching || undefined}>
      {empty ? (
        <p className={styles.countMain}>{MSG.empty}</p>
      ) : (
        <p className={styles.countMain}>{staff ? plural(data.staff, 'staff member', 'staff') : `${plural(data.families, 'family', 'families')}, ${plural(data.guardians, 'guardian', 'guardians')}`}</p>
      )}
      {!empty && !staff && paid && <p className={styles.body}>{`Up to ${plural(data.estimate, 'WhatsApp or SMS message', 'WhatsApp and SMS messages')}. WhatsApp and SMS use message credits. Your balance is ${NUMBER.format(data.balance)}.`}</p>}
      {!empty && !staff && channels.includes('email') && <p className={styles.body}>{`${plural(data.withEmail, 'guardian has', 'guardians have')} an email address.`}</p>}
      {!empty && !staff && data.unreachable > 0 && <p className={styles.body}>{`${plural(data.unreachable, 'family has', 'families have')} no guardian who receives messages. They are listed under Could not deliver.`}</p>}
      {data.creditWarning && !staff && <Alert tone="warning">{data.creditWarning}</Alert>}
    </div>
  );
}
