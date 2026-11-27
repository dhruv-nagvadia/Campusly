import { Button, Card, Select, Switch, TextArea, TextField } from '@/components/ui';
import { MIX_MODE_LABELS, MIX_MODES, NOTICE_MODE_LABELS, NOTICE_MODES, ROUND_TO_LABELS, ROUND_TO_VALUES, SEAT_MODE_LABELS, SEAT_MODES, type MixMode, type NoticeMode, type RoundTo, type SeatMode } from '@/domain/exams';
import { CLASS_KEYS, CLASS_LABELS, type ClassKey } from '@/domain/school';
import { digitsOnly } from '../examsUi';
import type { ExamSettingsLimitsDto } from '@/api/dto/exams';
import { USUAL_INSTRUCTIONS, type SettingsDraft } from './settingsDraft';
import page from '../exams.module.css';

interface Props {
  draft: SettingsDraft;
  errors: Record<string, string>;
  limits: ExamSettingsLimitsDto;
  quietHoursText: string;
  disabled: boolean;
  onChange: (patch: Partial<SettingsDraft>) => void;
}

const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

/** a6: the four rule cards: Date sheet and reminders, Seating and invigilation, Hall ticket, Marks and rounding. */
export function ExamRulesCards({ draft, errors, limits, quietHoursText, disabled, onChange }: Props) {
  return (
    <>
      <Card title="Date sheet and reminders">
        <div className={page.stack}>
          <TextField
            label="Date sheet notice (days)"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.noticeDays}
            disabled={disabled}
            onChange={(e) => onChange({ noticeDays: digitsOnly(e.target.value) })}
            error={errors.noticeDays}
            helper={`Whole days before the first paper, ${limits.noticeDaysMin} to ${limits.noticeDaysMax}.`}
          />
          <Select
            label="When it is late"
            value={draft.noticeMode}
            disabled={disabled}
            onChange={(e) => onChange({ noticeMode: e.target.value as NoticeMode })}
            options={NOTICE_MODES.map((m) => ({ value: m, label: NOTICE_MODE_LABELS[m] }))}
            helper={draft.noticeMode === 'block' ? 'The Principal can still send.' : undefined}
          />
          <TextField
            label="Evening reminder time"
            required
            inputMode="numeric"
            placeholder="HH:MM"
            autoComplete="off"
            value={draft.reminderTime}
            disabled={disabled}
            onChange={(e) => onChange({ reminderTime: timeText(e.target.value) })}
            error={errors.reminderTime}
            helper={`As HH:MM, ${limits.reminderTimeMin} to ${limits.reminderTimeMax}. Quiet hours are ${quietHoursText}.`}
          />
          <TextField
            label="Report before the paper (minutes)"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.reportingMinutes}
            disabled={disabled}
            onChange={(e) => onChange({ reportingMinutes: digitsOnly(e.target.value) })}
            error={errors.reportingMinutes}
            helper={`${limits.reportingMinutesMin} to ${limits.reportingMinutesMax} minutes.`}
          />
        </div>
      </Card>

      <Card title="Seating and invigilation">
        <div className={page.stack}>
          <Select label="Seat numbers" value={draft.seatMode} disabled={disabled} onChange={(e) => onChange({ seatMode: e.target.value as SeatMode })} options={SEAT_MODES.map((m) => ({ value: m, label: SEAT_MODE_LABELS[m] }))} />
          <Select label="Mix classes in a room" value={draft.mixMode} disabled={disabled} onChange={(e) => onChange({ mixMode: e.target.value as MixMode })} options={MIX_MODES.map((m) => ({ value: m, label: MIX_MODE_LABELS[m] }))} />
          <TextField
            label="Invigilators per room"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.invigilators}
            disabled={disabled}
            onChange={(e) => onChange({ invigilators: digitsOnly(e.target.value) })}
            error={errors.invigilators}
            helper={`${limits.invigilatorsMin} to ${limits.invigilatorsMax}.`}
          />
          <Switch label="Office staff may invigilate" checked={draft.nonTeachingInvigilate} disabled={disabled} onChange={(e) => onChange({ nonTeachingInvigilate: e.target.checked })} />
        </div>
      </Card>

      <Card title="Hall ticket">
        <div className={page.stack}>
          <Switch label="Show the student's photo" checked={draft.hallTicketPhoto} disabled={disabled} onChange={(e) => onChange({ hallTicketPhoto: e.target.checked })} helper="A blank frame is printed when there is no photo." />
          <Switch label="Show the Principal's signature" checked={draft.hallTicketSignature} disabled={disabled} onChange={(e) => onChange({ hallTicketSignature: e.target.checked })} />
          <TextArea
            label="Instructions"
            rows={4}
            value={draft.hallTicketInstructions}
            maxLength={limits.instructionsMax}
            disabled={disabled}
            onChange={(e) => onChange({ hallTicketInstructions: e.target.value })}
            error={errors.hallTicketInstructions}
            helper={`${draft.hallTicketInstructions.length} of ${limits.instructionsMax} characters.`}
          />
          {draft.hallTicketInstructions !== USUAL_INSTRUCTIONS && !disabled && (
            <div>
              <Button size="sm" variant="ghost" onClick={() => onChange({ hallTicketInstructions: USUAL_INSTRUCTIONS })}>
                Use the usual text
              </Button>
            </div>
          )}
          <Select
            label="Students see their own date sheet from"
            value={draft.studentFromClass}
            disabled={disabled}
            onChange={(e) => onChange({ studentFromClass: e.target.value as ClassKey })}
            options={CLASS_KEYS.map((k) => ({ value: k, label: CLASS_LABELS[k] }))}
          />
        </div>
      </Card>

      <Card title="Marks and rounding">
        <div className={page.stack}>
          <Select
            label="Show term totals as"
            value={String(draft.roundTo)}
            disabled={disabled}
            onChange={(e) => onChange({ roundTo: Number(e.target.value) as RoundTo })}
            options={ROUND_TO_VALUES.map((v) => ({ value: String(v), label: ROUND_TO_LABELS[v] }))}
            helper="New formulas start with this."
          />
          <Switch
            label="No classes during exams"
            checked={draft.noClassesDuringExams}
            disabled={disabled}
            onChange={(e) => onChange({ noClassesDuringExams: e.target.checked })}
            helper="Every day of an exam is a non-teaching day for the class, not only the days with a paper."
          />
        </div>
      </Card>
    </>
  );
}
