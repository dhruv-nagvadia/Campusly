import { ArrowLeftRight, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useGetStudentQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Badge, Button, PageHeader, Tabs } from '@/components/ui';
import type { ConsentPurpose, CorrectionField } from '@/domain/students';
import { StudentAttendanceTab } from '@/features/attendance/parts/StudentAttendanceTab';
import { StudentNotesTab } from '@/features/diary/parts/StudentNotesTab';
import { FeesTab } from '@/features/fees/parts/FeesTab';
import { useDocumentTitle } from '@/lib/hooks';
import { formatMobile } from '@/lib/format';
import { ChangeStatusModal } from '../parts/ChangeStatusModal';
import { RecordConsentModal, WithdrawConsentModal } from '../parts/ConsentModals';
import { CorrectionModal } from '../parts/CorrectionModal';
import { CorrectionsTab } from '../parts/CorrectionsTab';
import { DocumentsTab } from '../parts/DocumentsTab';
import { EditStudentDrawer } from '../parts/EditStudentDrawer';
import { FamilyTab } from '../parts/FamilyTab';
import { HistoryTab } from '../parts/HistoryTab';
import { OverviewTab } from '../parts/OverviewTab';
import { StudentStatusBadge } from '../parts/StudentBadges';
import { SubjectsTab } from '../parts/SubjectsTab';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../students.module.css';

type TabId = 'overview' | 'family' | 'subjects' | 'history' | 'documents' | 'corrections' | 'fees' | 'attendance' | 'notes';
type Dialog =
  | { kind: 'edit' }
  | { kind: 'status' }
  | { kind: 'consent'; purposes?: ConsentPurpose[] }
  | { kind: 'withdraw'; consentId: string }
  | { kind: 'correction'; field?: CorrectionField };

const TAB_IDS: TabId[] = ['overview', 'family', 'subjects', 'history', 'documents', 'corrections', 'fees', 'attendance', 'notes'];

/** Flow 9, screen 3: the whole child in one place, with the Family, Subjects, Enrolment history, Documents and Corrections tabs. */
export function StudentProfilePage() {
  const { schoolId, isTrust } = useSchoolArea();
  const { studentId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: s, isLoading, error, refetch } = useGetStudentQuery({ schoolId, studentId });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  useDocumentTitle(s ? s.name : 'Student');

  const asked = params.get('tab');
  const tab: TabId = TAB_IDS.find((t) => t === asked) ?? 'overview';
  const setTab = (id: string) => {
    const next = new URLSearchParams(params);
    if (id === 'overview') next.delete('tab');
    else next.set('tab', id);
    setParams(next, { replace: true });
  };

  const reason = s ? (s.readOnlyReason ?? undefined) : undefined;
  const statusReason = s ? (s.readOnlyReason ?? s.yearReason ?? (s.status === 'tc_issued' || s.status === 'alumni' ? 'This record is read-only.' : undefined)) : undefined;
  const dialogOf = <K extends Dialog['kind']>(kind: K) => (dialog?.kind === kind ? (dialog as Extract<Dialog, { kind: K }>) : null);
  const withdrawing = dialogOf('withdraw');
  const consentToWithdraw = s && withdrawing ? s.consents.find((c) => c.id === withdrawing.consentId) : undefined;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Student profile"
        subtitle={s ? `${s.schoolName}${s.year ? ` · ${s.year.name}` : ''}` : undefined}
        breadcrumb={[
          ...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []),
          { label: 'Students', to: `/schools/${schoolId}/students` },
          { label: s?.name ?? 'Student' },
        ]}
        actions={
          s && (
            <div className={styles.pageActions}>
              <Button variant="secondary" iconLeft={<ArrowLeftRight size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'status' })} disabled={!s.can.changeStatus} title={statusReason}>
                Change status
              </Button>
              <Button iconLeft={<Pencil size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'edit' })} disabled={!s.can.edit} title={reason}>
                Edit
              </Button>
            </div>
          )
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {s && (
          <>
            {s.readOnlyReason && <Alert tone="info">{s.readOnlyReason}</Alert>}
            {!s.readOnlyReason && s.yearReason && <Alert tone="info">{s.yearReason}</Alert>}

            <div className={styles.profileHead}>
              <Avatar name={s.name} size="lg" />
              <div className={styles.profileText}>
                <h2 className={styles.profileName}>{s.name}</h2>
                <span className={styles.muted}>
                  {s.enrolment ? `${s.enrolment.divisionLabel ?? s.enrolment.classLabel}${s.enrolment.roll ? ` · Roll ${s.enrolment.roll}` : ''}` : 'Not enrolled this year'} · {s.admissionNo}
                </span>
                {s.primaryGuardian && (
                  <span className={styles.muted}>
                    {s.primaryGuardian.name} ({s.primaryGuardian.relation}) · {s.primaryGuardian.mobile.replace(/\D/g, '').length === 10 ? formatMobile(s.primaryGuardian.mobile) : s.primaryGuardian.mobile}
                  </span>
                )}
                <span className={styles.tags}>
                  <StudentStatusBadge status={s.status} />
                  {s.rte && <Badge tone="info">RTE</Badge>}
                  {s.cwsn && <Badge tone="info">CWSN</Badge>}
                  {s.medicalAlert && <Badge tone="danger">Medical alert: {s.medicalAlert}</Badge>}
                  {s.docs.present < s.docs.total && <Badge tone="warning">{`${s.docs.present} of ${s.docs.total} papers`}</Badge>}
                  {s.pendingCorrections.length > 0 && <Badge tone="warning">Correction pending</Badge>}
                </span>
              </div>
            </div>

            <Tabs
              label="Student sections"
              value={tab}
              onChange={setTab}
              items={[
                { id: 'overview', label: 'Overview' },
                { id: 'family', label: 'Family', hidden: !s.can.viewFamily },
                { id: 'subjects', label: 'Subjects' },
                { id: 'history', label: 'Enrolment history' },
                { id: 'documents', label: 'Documents', hidden: !s.can.viewDocuments },
                { id: 'corrections', label: 'Corrections and certificates', hidden: !s.can.viewCorrections },
                { id: 'fees', label: 'Fees', hidden: !s.can.viewFees },
                { id: 'attendance', label: 'Attendance' },
                { id: 'notes', label: 'Notes' },
              ]}
            />

            <div role="tabpanel">
              {tab === 'overview' && (
                <OverviewTab
                  student={s}
                  onCorrect={(field) => setDialog({ kind: 'correction', field })}
                  onRecordConsent={(purposes) => setDialog({ kind: 'consent', purposes })}
                  onWithdraw={(consentId) => setDialog({ kind: 'withdraw', consentId })}
                />
              )}
              {tab === 'family' && <FamilyTab schoolId={schoolId} studentId={s.id} studentName={s.name} schoolName={s.schoolName} />}
              {tab === 'subjects' && <SubjectsTab schoolId={schoolId} studentId={s.id} />}
              {tab === 'history' && <HistoryTab schoolId={schoolId} studentId={s.id} />}
              {tab === 'documents' && <DocumentsTab schoolId={schoolId} studentId={s.id} studentName={s.name} />}
              {tab === 'fees' && s.can.viewFees && <FeesTab schoolId={schoolId} studentId={s.id} />}
              {tab === 'attendance' && <StudentAttendanceTab schoolId={schoolId} studentId={s.id} />}
              {tab === 'notes' && <StudentNotesTab schoolId={schoolId} studentId={s.id} studentName={s.name} />}
              {tab === 'corrections' && <CorrectionsTab schoolId={schoolId} studentId={s.id} onRequest={() => setDialog({ kind: 'correction' })} />}
            </div>

            {dialog?.kind === 'edit' && (
              <EditStudentDrawer schoolId={schoolId} student={s} onClose={() => setDialog(null)} onNeedConsent={(purposes) => setDialog({ kind: 'consent', purposes })} />
            )}
            {dialog?.kind === 'status' && <ChangeStatusModal schoolId={schoolId} student={s} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'consent' && <RecordConsentModal schoolId={schoolId} student={s} purposes={dialog.purposes} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'withdraw' && consentToWithdraw && <WithdrawConsentModal schoolId={schoolId} student={s} consent={consentToWithdraw} onClose={() => setDialog(null)} />}
            {dialog?.kind === 'correction' && <CorrectionModal schoolId={schoolId} student={s} field={dialog.field} onClose={() => setDialog(null)} />}
          </>
        )}
      </QueryState>
    </div>
  );
}
