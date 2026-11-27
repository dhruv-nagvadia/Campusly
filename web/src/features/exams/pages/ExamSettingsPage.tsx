import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ExamGroupsDto, ExamSettingsDto } from '@/api/dto/exams';
import { useGetExamGroupsQuery, useGetExamSettingsQuery, useSaveExamGroupsMutation, useSaveExamSettingsMutation } from '@/api/endpoints/exams';
import { Alert, Button, Card, PageHeader, useToast } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { focusFirstError, serverFields } from '@/features/students/forms';
import { EXAM_TEXTS } from '@/domain/exams';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { ExamCellCard } from '../parts/ExamCellCard';
import { ExamGroupsCard } from '../parts/ExamGroupsCard';
import { ExamQueryState, isDenied } from '../parts/ExamQueryState';
import { ExamRulesCards } from '../parts/ExamRulesCards';
import { ExamTabs } from '../parts/ExamTabs';
import { useLeaveGuard } from '../parts/LeaveGuard';
import { draftOfGroup, draftOfSettings, groupsInput, groupsProblems, settingsFieldKey, settingsInput, settingsProblems, type GroupDraft, type SettingsDraft } from '../parts/settingsDraft';
import styles from '../examSettings.module.css';
import page from '../exams.module.css';

const SUBTITLE = 'Exam groups, the exam cell and the rules for notices and hall tickets.';

/** Flow 15a-1, screen a6: exam groups, the exam cell and the settings. The Principal saves (two separate saves); others read. */
export function ExamSettingsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Exam settings');
  const settings = useGetExamSettingsQuery({ schoolId });
  const groups = useGetExamGroupsQuery({ schoolId });
  const error = settings.error ?? groups.error;
  const retry = () => {
    void settings.refetch();
    void groups.refetch();
  };
  return (
    <div className={page.page}>
      {(!settings.data || !groups.data || isDenied(error)) && <PageHeader title="Exam settings" subtitle={SUBTITLE} />}
      <ExamQueryState loading={settings.isLoading || groups.isLoading} error={error} retry={retry} lines={10}>
        {settings.data && groups.data && <SettingsView schoolId={schoolId} settings={settings.data} groups={groups.data} />}
      </ExamQueryState>
    </div>
  );
}

function SettingsView({ schoolId, settings, groups }: { schoolId: string; settings: ExamSettingsDto; groups: ExamGroupsDto }) {
  const toast = useToast();
  const [saveSettings, { isLoading: savingSettings }] = useSaveExamSettingsMutation();
  const [saveGroups, { isLoading: savingGroups }] = useSaveExamGroupsMutation();

  const baseSettings = draftOfSettings(settings);
  const [sEdit, setSEdit] = useState<SettingsDraft | null>(null);
  const sDraft = sEdit ?? baseSettings;
  const [sTried, setSTried] = useState(false);
  const [sServer, setSServer] = useState<Record<string, string>>({});
  const [sError, setSError] = useState<string | null>(null);
  const [freshPreview, setFreshPreview] = useState<{ from: ExamSettingsDto; lines: string[] } | null>(null);
  const sDirty = sEdit !== null && JSON.stringify(sEdit) !== JSON.stringify(baseSettings);

  const baseGroups = groups.groups.map(draftOfGroup);
  const [gEdit, setGEdit] = useState<GroupDraft[] | null>(null);
  const gDraft = gEdit ?? baseGroups;
  const [gTried, setGTried] = useState(false);
  const [gServer, setGServer] = useState<Record<string, string>>({});
  const [gError, setGError] = useState<string | null>(null);
  const gDirty = gEdit !== null && JSON.stringify(gEdit) !== JSON.stringify(baseGroups);

  const { modal } = useLeaveGuard(sDirty || gDirty, savingSettings || savingGroups);

  const sReason = settings.can.edit ? null : (settings.readOnlyReason ?? EXAM_TEXTS.principalOnlySettings);
  const gReason = groups.can.edit ? null : (groups.readOnlyReason ?? EXAM_TEXTS.principalOnlySettings);
  const sDisabled = !settings.can.edit || savingSettings;
  const gDisabled = !groups.can.edit || savingGroups;
  const preview = freshPreview && freshPreview.from === settings ? freshPreview.lines : settings.preview;

  const sErrors = { ...sServer, ...(sTried ? settingsProblems(sDraft, settings.limits) : {}) };
  const gErrors = { ...gServer, ...(gTried ? groupsProblems(gDraft, groups.classes, groups.limits.nameMax, groups.limits.groupsMax) : {}) };

  const changeSettings = (patch: Partial<SettingsDraft>) => {
    setSEdit({ ...sDraft, ...patch });
    setSServer({});
    setSError(null);
  };
  const changeGroups = (next: GroupDraft[]) => {
    setGEdit(next);
    setGServer({});
    setGError(null);
  };

  const submitSettings = async () => {
    setSTried(true);
    setSError(null);
    if (Object.keys(settingsProblems(sDraft, settings.limits)).length > 0) {
      setSServer({});
      return focusFirstError();
    }
    try {
      const res = await saveSettings({ schoolId, body: settingsInput(sDraft) }).unwrap();
      setFreshPreview({ from: settings, lines: res.preview });
      setSEdit(null);
      setSTried(false);
      setSServer({});
      toast('Exam settings saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: Record<string, string> = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          const key = settingsFieldKey(name);
          if (key) mapped[key] = msg;
          else rest.push(msg);
        }
        setSServer(mapped);
        setSError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setSError(errorMessage(e));
    }
  };

  const submitGroups = async () => {
    setGTried(true);
    setGError(null);
    if (Object.keys(groupsProblems(gDraft, groups.classes, groups.limits.nameMax, groups.limits.groupsMax)).length > 0) {
      setGServer({});
      return focusFirstError();
    }
    try {
      await saveGroups({ schoolId, body: groupsInput(gDraft, groups.classes) }).unwrap();
      setGEdit(null);
      setGTried(false);
      setGServer({});
      toast('Exam groups saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: Record<string, string> = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          if (/^groups(\.\d+\.\w+)?$/.test(name)) mapped[name] = msg;
          else rest.push(msg);
        }
        setGServer(mapped);
        setGError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setGError(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Exam settings" subtitle={SUBTITLE} />
      <ExamTabs schoolId={schoolId} active="settings" viewSetup yearId={groups.year.id} />
      {sReason && <Alert tone="info">{sReason}</Alert>}
      {!settings.saved && (
        <Alert tone="warning" title="Using standard settings.">
          Save to confirm them for your school.
        </Alert>
      )}

      <div className={styles.cards}>
        {gError && <Alert tone="danger">{gError}</Alert>}
        <ExamGroupsCard groups={gDraft} data={groups} errors={gErrors} disabled={gDisabled} onChange={changeGroups} />
        <div className={`${page.saveBar} ${styles.wide}`}>
          <div className={page.buttons}>
            <Button variant="secondary" disabled={!gDirty || savingGroups} onClick={() => { setGEdit(null); setGTried(false); setGServer({}); setGError(null); }}>
              Discard changes
            </Button>
            <Button loading={savingGroups} disabled={!groups.can.edit || !gDirty} onClick={() => void submitGroups()}>
              Save groups
            </Button>
          </div>
          {gReason && <p className={page.small}>{gReason}</p>}
          {gDirty && <p className={page.small}>You have group changes that are not saved.</p>}
        </div>

        {sError && <Alert tone="danger">{sError}</Alert>}
        <ExamCellCard data={settings} members={sDraft.members} errors={sErrors} disabled={sDisabled} onChange={(members) => changeSettings({ members })} />
        <ExamRulesCards draft={sDraft} errors={sErrors} limits={settings.limits} quietHoursText={settings.quietHoursText} disabled={sDisabled} onChange={changeSettings} />
        <Card title="In short" className={styles.wide}>
          <div className={page.stack}>
            <ul className={page.list} aria-live="polite">
              {preview.map((line) => (
                <li key={line} className={page.listItem}>
                  {line}
                </li>
              ))}
            </ul>
            {sDirty && <p className={page.small}>This summary changes after you save.</p>}
          </div>
        </Card>
        <div className={`${page.saveBar} ${styles.wide}`}>
          <div className={page.buttons}>
            <Button variant="secondary" disabled={!sDirty || savingSettings} onClick={() => { setSEdit(null); setSTried(false); setSServer({}); setSError(null); }}>
              Discard changes
            </Button>
            <Button loading={savingSettings} disabled={!settings.can.edit || !sDirty} onClick={() => void submitSettings()}>
              Save settings
            </Button>
          </div>
          {sReason && <p className={page.small}>{sReason}</p>}
          {sDirty && <p className={page.small}>You have changes that are not saved.</p>}
          {settings.saved && settings.updatedBy && settings.updatedAt !== null ? (
            <p className={page.small}>{`Last saved by ${settings.updatedBy}, ${formatDateTime(settings.updatedAt)}.`}</p>
          ) : (
            !settings.saved && <p className={page.small}>Using standard settings. Save to confirm them for your school.</p>
          )}
        </div>
      </div>
      {modal}
    </>
  );
}
