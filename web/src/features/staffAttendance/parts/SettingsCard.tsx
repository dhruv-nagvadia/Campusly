import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { SettingsDto, ShiftsDto } from '@/api/dto/staffAttendance';
import { useSaveStaffAttSettingsMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Card, Modal, Switch, TextField, useToast } from '@/components/ui';
import { dateText } from '@/domain/leave';
import { CLOSE_DAY_MAX, RADIUS_MAX, RADIUS_MIN, REG_LIMIT_MAX, REG_WINDOW_MAX, settingsProblems } from '@/domain/staffAttendance';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../shifts.module.css';

const NO_SETTINGS = 'Only the HR Executive and the Administrative Officer can change this.';
const KEYS = ['lat', 'lng', 'radiusM', 'regLimit', 'regWindowDays', 'summaryTime', 'closeCutoffDay'] as const;

interface Draft {
  lat: string;
  lng: string;
  radiusM: string;
  appPunchTeaching: boolean;
  appPunchNonTeaching: boolean;
  punchOutRequired: boolean;
  regLimit: string;
  regWindowDays: string;
  summaryTime: string;
  closeCutoffDay: string;
}

const toDraft = (s: SettingsDto): Draft => ({
  lat: String(s.lat),
  lng: String(s.lng),
  radiusM: String(s.radiusM),
  appPunchTeaching: s.appPunchTeaching,
  appPunchNonTeaching: s.appPunchNonTeaching,
  punchOutRequired: s.punchOutRequired,
  regLimit: String(s.regLimit),
  regWindowDays: String(s.regWindowDays),
  summaryTime: s.summaryTime,
  closeCutoffDay: String(s.closeCutoffDay),
});

const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const decimal = (t: string): number => (/^-?\d+(\.\d+)?$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const digits = (v: string): string => v.replace(/[^\d]/g, '');
const decimalText = (v: string): string => v.replace(/[^\d.-]/g, '');
const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

function inputOf(d: Draft) {
  return {
    lat: decimal(d.lat),
    lng: decimal(d.lng),
    radiusM: whole(d.radiusM),
    appPunchTeaching: d.appPunchTeaching,
    appPunchNonTeaching: d.appPunchNonTeaching,
    punchOutRequired: d.punchOutRequired,
    regLimit: whole(d.regLimit),
    regWindowDays: whole(d.regWindowDays),
    summaryTime: d.summaryTime.trim(),
    closeCutoffDay: whole(d.closeCutoffDay),
  };
}

const problemsOf = (d: Draft): FormErrors => {
  const i = inputOf(d);
  return settingsProblems({
    lat: i.lat,
    lng: i.lng,
    radiusM: i.radiusM,
    appPunch: { Teaching: i.appPunchTeaching, 'Non-teaching': i.appPunchNonTeaching },
    punchOutRequired: i.punchOutRequired,
    regLimit: i.regLimit,
    regWindowDays: i.regWindowDays,
    summaryTime: i.summaryTime,
    closeCutoffDay: i.closeCutoffDay,
  });
};

/** Flow 13d, screen D7: the campus point, app punch, missed-punch limits, summary time and the month cut-off day. */
export function SettingsCard({ schoolId, data }: { schoolId: string; data: ShiftsDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveStaffAttSettingsMutation();
  const [edit, setEdit] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  // What the server returned after Save, shown until the refetch brings the same values.
  const [fresh, setFresh] = useState<{ from: SettingsDto; result: SettingsDto } | null>(null);

  const base = fresh && fresh.from === data.settings ? fresh.result : data.settings;
  const baseDraft = toDraft(base);
  const draft = edit ?? baseDraft;
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(baseDraft);
  const can = data.can.settings;
  const locked = !can || saving;

  const blocker = useBlocker(dirty && !saving);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (patch: Partial<Draft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };
  const discard = () => {
    setEdit(null);
    setTried(false);
    setServerErrors({});
    setFormError(null);
  };

  const problems = problemsOf(draft);
  const errors: FormErrors = { ...serverErrors, ...(tried ? problems : {}) };
  // A box is checked as the person types once it has been wrong or after a Save try.
  const live = (k: string): string | undefined => errors[k] ?? (edit && problems[k] && edit[k as keyof Draft] !== baseDraft[k as keyof Draft] ? problems[k] : undefined);

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(problems).length > 0) return focusFirstError();
    try {
      const result = await save({ schoolId, body: inputOf(draft) }).unwrap();
      setFresh({ from: data.settings, result: result.settings });
      setEdit(null);
      setTried(false);
      setServerErrors({});
      toast('Settings saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(fields)) {
          if ((KEYS as readonly string[]).includes(k)) mapped[k] = v;
          else rest.push(v);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Card title="Attendance settings">
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className={styles.muted}>{`Attendance is kept from ${dateText(base.startsOn)}. A change here never rewrites days that are already closed.`}</p>
        {!can && <Alert tone="info">{NO_SETTINGS}</Alert>}
        {!base.saved && <Alert tone="warning">These are the starter values. Save to confirm them.</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}

        <h3 className={styles.groupTitle}>Campus point for the app punch</h3>
        <div className={`${styles.fields} ${styles.fieldsWide}`}>
          <TextField
            label="Campus latitude"
            required
            inputMode="decimal"
            autoComplete="off"
            value={draft.lat}
            onChange={(e) => change({ lat: decimalText(e.target.value) })}
            disabled={locked}
            error={live('lat')}
            helper="The campus point. A punch from the app is checked against it."
          />
          <TextField
            label="Campus longitude"
            required
            inputMode="decimal"
            autoComplete="off"
            value={draft.lng}
            onChange={(e) => change({ lng: decimalText(e.target.value) })}
            disabled={locked}
            error={live('lng')}
            helper="Open the campus on a map, press and hold the point, and copy the two numbers."
          />
          <TextField
            label="Radius (metres)"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.radiusM}
            onChange={(e) => change({ radiusM: digits(e.target.value) })}
            disabled={locked}
            error={live('radiusM')}
            helper={`Staff must be within this distance of the campus point. ${RADIUS_MIN} to ${RADIUS_MAX} metres.`}
          />
        </div>

        <h3 className={styles.groupTitle}>Punching</h3>
        <div className={styles.fields}>
          <Switch
            label="App punch for Teaching staff"
            checked={draft.appPunchTeaching}
            onChange={(e) => change({ appPunchTeaching: e.target.checked })}
            disabled={locked}
            helper="When off, Teaching staff are marked from the school's device."
          />
          <Switch
            label="App punch for Non-teaching staff"
            checked={draft.appPunchNonTeaching}
            onChange={(e) => change({ appPunchNonTeaching: e.target.checked })}
            disabled={locked}
            helper="When off, Non-teaching staff are marked from the school's device."
          />
          <div className={styles.span}>
            <Switch
              label="Punch out is required"
              checked={draft.punchOutRequired}
              onChange={(e) => change({ punchOutRequired: e.target.checked })}
              disabled={locked}
              helper="When on, a day with a punch in and no punch out is flagged Out missing."
            />
          </div>
        </div>

        <h3 className={styles.groupTitle}>Missed punches, summary and month close</h3>
        <div className={`${styles.fields} ${styles.fieldsWide}`}>
          <TextField
            label="Missed punches allowed each month"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.regLimit}
            onChange={(e) => change({ regLimit: digits(e.target.value) })}
            disabled={locked}
            error={live('regLimit')}
            helper={`For each person. 0 to ${REG_LIMIT_MAX}.`}
          />
          <TextField
            label="Days to send a missed punch"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.regWindowDays}
            onChange={(e) => change({ regWindowDays: digits(e.target.value) })}
            disabled={locked}
            error={live('regWindowDays')}
            helper={`How many days back a missed punch can be sent. 1 to ${REG_WINDOW_MAX} days.`}
          />
          <TextField
            label="Daily summary time"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="HH:MM"
            value={draft.summaryTime}
            onChange={(e) => change({ summaryTime: timeText(e.target.value) })}
            disabled={locked}
            error={live('summaryTime')}
            helper="When HR gets the list of staff who have not punched."
          />
          <TextField
            label="Month cut-off day"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.closeCutoffDay}
            onChange={(e) => change({ closeCutoffDay: digits(e.target.value) })}
            disabled={locked}
            error={live('closeCutoffDay')}
            helper={`A month closes by itself on this day of the next month unless HR keeps it open. 1 to ${CLOSE_DAY_MAX}.`}
          />
        </div>

        <div className={styles.buttons}>
          <Button type="submit" loading={saving} disabled={!can || !dirty}>
            Save settings
          </Button>
          <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
            Discard changes
          </Button>
          {dirty && <span className={styles.small}>You have changes that are not saved.</span>}
        </div>
      </form>

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the attendance settings are not saved."
        footer={
          <>
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              Stay here
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Leave and discard
            </Button>
          </>
        }
      />
    </Card>
  );
}
