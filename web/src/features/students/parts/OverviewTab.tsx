import { Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AddressDto, StudentDto } from '@/api/dto/students';
import { Badge, Button, Card, IconButton, KeyValueList, type KeyValueItem } from '@/components/ui';
import { CONSENT_PURPOSE_LABELS, STUDENT_GENDER_LABELS, type ConsentPurpose, type CorrectionField } from '@/domain/students';
import { formatDate, formatMobile } from '@/lib/format';
import { ApaarBadge } from './StudentBadges';
import styles from '../students.module.css';

const addressText = (a: AddressDto): string => [a.line1, a.line2, a.area, a.city, a.district, `${a.state} ${a.pin}`].filter(Boolean).join(', ');

interface OverviewTabProps {
  student: StudentDto;
  onCorrect: (field: CorrectionField) => void;
  onRecordConsent: (purposes?: ConsentPurpose[]) => void;
  onWithdraw: (consentId: string) => void;
}

/** Flow 9, screen 3 (Overview): identity, class, government IDs, welfare, address and the consents on file. */
export function OverviewTab({ student: s, onCorrect, onRecordConsent, onWithdraw }: OverviewTabProps) {
  const hasConsent = (p: ConsentPurpose) => s.consents.some((c) => c.purpose === p && c.active);

  /** A locked value with a pencil that opens Request correction. */
  const correctable = (field: CorrectionField, text: ReactNode): ReactNode => (
    <span className={styles.pencilRow}>
      <span>
        {text}
        {s.pendingCorrections.includes(field) && (
          <>
            {' '}
            <Badge tone="warning">Correction pending</Badge>
          </>
        )}
      </span>
      {s.can.correction && !s.pendingCorrections.includes(field) && (
        <IconButton label={`Request a correction to ${currentCorrectionLabel(field)}`} icon={<Pencil size={16} aria-hidden="true" />} size="sm" onClick={() => onCorrect(field)} />
      )}
    </span>
  );

  /** A sensitive value: the value, or "Consent needed" with a link to Record consent. */
  const sensitive = (purpose: ConsentPurpose, value: string | null | undefined): ReactNode => {
    if (s.identifiersHidden) return 'Not shown to your role';
    if (value) return value;
    if (hasConsent(purpose)) return 'Not given';
    return (
      <span className={styles.inline}>
        <span className={styles.muted}>Consent needed</span>
        {s.can.consent && (
          <Button size="sm" variant="ghost" onClick={() => onRecordConsent([purpose])}>
            Record consent
          </Button>
        )}
      </span>
    );
  };

  const identity: KeyValueItem[] = [
    { label: 'First name', value: correctable('firstName', s.firstName) },
    { label: 'Middle name', value: correctable('middleName', s.middleName ?? '') },
    { label: 'Surname', value: correctable('lastName', s.lastName) },
    { label: 'Gender', value: correctable('gender', STUDENT_GENDER_LABELS[s.gender]) },
    { label: 'Date of birth', value: correctable('dob', `${formatDate(s.dob)} (${s.age} years)`) },
    { label: 'In words', value: s.dobWords },
    { label: 'Blood group', value: s.bloodGroup },
    { label: 'Mother tongue', value: s.motherTongue },
    { label: 'Nationality', value: s.nationality },
  ];

  const school: KeyValueItem[] = [
    { label: 'Admission number', value: s.admissionNo },
    { label: 'Academic year', value: s.year?.name ?? '' },
    { label: 'Class', value: s.enrolment?.classLabel ?? 'Not enrolled this year' },
    { label: 'Division', value: s.enrolment?.divisionLabel ?? 'Not placed yet' },
    { label: 'Roll number', value: s.enrolment?.roll ?? '' },
    { label: 'Medium', value: s.medium },
    { label: 'Date of joining', value: formatDate(s.joinedOn) },
    { label: 'Previous school', value: s.previousSchool },
    ...(s.statusDate ? [{ label: 'Status since', value: `${formatDate(s.statusDate)}${s.statusReason ? `. ${s.statusReason}` : ''}` }] : []),
  ];

  const government: KeyValueItem[] = [
    { label: 'Aadhaar', value: s.identifiersHidden ? 'Not shown to your role' : s.aadhaarMasked ? s.aadhaarMasked : sensitive('aadhaar', '') },
    { label: 'UDISE+ PEN', value: s.pen },
    {
      label: 'APAAR ID',
      value: s.identifiersHidden ? (
        'Not shown to your role'
      ) : (
        <span className={styles.inline}>
          {s.apaarId ?? (hasConsent('apaar') ? 'Not given' : sensitive('apaar', ''))}
          <ApaarBadge status={s.apaarStatus} />
        </span>
      ),
    },
    { label: 'Category', value: sensitive('category', s.category) },
    { label: 'Religion', value: sensitive('religion', s.religion) },
    { label: 'Child with special needs', value: s.cwsn ?? 'No' },
    { label: 'Below poverty line', value: s.bpl ? 'Yes' : 'No' },
    { label: 'Admitted under RTE', value: s.rte ? 'Yes' : 'No' },
    { label: 'Medical alert', value: s.medicalAlert ?? 'None' },
  ];

  return (
    <div className={styles.stack}>
      <p className={styles.muted}>Name and date of birth changes need a correction request.</p>
      <div className={styles.cols}>
        <Card title="Identity">
          <KeyValueList items={identity} />
        </Card>
        <Card title="Class and school">
          <KeyValueList items={school} />
        </Card>
        <Card title="Government and welfare">
          <KeyValueList items={government} />
        </Card>
        <Card title="Address">
          <KeyValueList
            items={[
              { label: 'Current address', value: addressText(s.currentAddress) },
              { label: 'Permanent address', value: s.permanentAddress ? addressText(s.permanentAddress) : 'Same as the current address' },
              { label: 'Primary guardian', value: s.primaryGuardian ? `${s.primaryGuardian.name} (${s.primaryGuardian.relation}), ${s.primaryGuardian.mobile.replace(/\D/g, '').length === 10 ? formatMobile(s.primaryGuardian.mobile) : s.primaryGuardian.mobile}` : '' },
            ]}
          />
        </Card>
      </div>

      <Card
        title="Consent"
        actions={
          s.can.consent ? (
            <Button size="sm" variant="secondary" onClick={() => onRecordConsent()}>
              Record consent
            </Button>
          ) : undefined
        }
      >
        {s.consents.length === 0 ? (
          <p className={styles.muted}>No consent is recorded. Aadhaar, category, religion and APAAR ID are not stored without it.</p>
        ) : (
          <div>
            {s.consents.map((c) => (
              <div key={c.id} className={styles.consentRow}>
                <span className={styles.itemHead}>
                  <strong>{CONSENT_PURPOSE_LABELS[c.purpose]}</strong>
                  {c.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Withdrawn</Badge>}
                </span>
                <span className={styles.docMeta}>
                  Given by {c.guardianName} · {c.methodLabel} · {formatDate(c.date)} · Wording {c.wordingVersion}
                </span>
                <span className={styles.docMeta}>Recorded by {c.recordedBy}{c.scanName ? ` · ${c.scanName}` : ''}</span>
                {c.active && s.can.consent && (
                  <div>
                    <Button size="sm" variant="ghost" onClick={() => onWithdraw(c.id)} aria-label={`Withdraw consent for ${c.purposeLabel}`}>
                      Withdraw consent
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function currentCorrectionLabel(field: CorrectionField): string {
  return { firstName: 'the first name', middleName: 'the middle name', lastName: 'the surname', dob: 'the date of birth', gender: 'the gender' }[field];
}
