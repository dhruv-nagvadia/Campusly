import { Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useGetTrustProfileQuery } from '@/api/endpoints/trust';
import { Alert, Badge, Button, Card, KeyValueList, PageHeader } from '@/components/ui';
import { REGISTERED_AS_LABELS } from '@/domain/documents';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { EditProfileDrawer } from '../parts/EditProfileDrawer';
import { QueryState } from '@/components/layout/QueryState';
import { ReadOnlyBanner } from '../parts/ReadOnlyBanner';
import { useTrust } from '../useTrust';
import styles from '../trust.module.css';

const LANGUAGE_NAMES = { en: 'English', gu: 'Gujarati', hi: 'Hindi' } as const;
const TIMEZONE_NAMES = { 'Asia/Kolkata': 'India Standard Time (IST)', 'Asia/Dubai': 'Gulf Standard Time (Dubai)', 'Asia/Singapore': 'Singapore Time' } as const;

/** Flow 3, screen 2: Trust profile. Two read-only cards; Edit profile opens the drawer. */
export function TrustProfilePage() {
  useDocumentTitle('Trust profile');
  const { caps } = useTrust();
  const { data, isLoading, error, refetch } = useGetTrustProfileQuery();
  const [editing, setEditing] = useState(false);

  /** A value, or an "Add" button when it is empty and the person may edit. */
  const val = (text: string | undefined | null): ReactNode =>
    text ? (
      text
    ) : caps.editSetup ? (
      <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
        Add
      </Button>
    ) : (
      ''
    );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Trust profile"
        subtitle="Legal details used on receipts, certificates and government filings."
        actions={
          caps.editSetup && data ? (
            <Button iconLeft={<Pencil size={16} aria-hidden="true" />} onClick={() => setEditing(true)}>
              Edit profile
            </Button>
          ) : undefined
        }
      />
      <ReadOnlyBanner />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <>
            {data.missing.length > 0 && (
              <Alert tone="warning" title="Your profile is not complete">
                Still to fill: {data.missing.join(', ')}.
              </Alert>
            )}
            <div className={styles.cols}>
              <Card title="Legal entity">
                <KeyValueList
                  items={[
                    { label: 'Registered as', value: val(data.registeredAs ? REGISTERED_AS_LABELS[data.registeredAs] : '') },
                    { label: 'Trust legal name', value: val(data.legalName) },
                    { label: 'Registration number', value: val(data.registrationNo) },
                    { label: 'Registration date', value: data.registrationDate ? formatDate(data.registrationDate) : '' },
                    { label: 'PAN', value: val(data.pan) },
                    { label: '12AB number', value: data.twelveAB },
                    { label: '80G number', value: data.eightyG },
                    {
                      label: 'GST registration',
                      value:
                        data.gstRegistered === null ? (
                          val('')
                        ) : data.gstRegistered ? (
                          <span className={styles.inline}>
                            {data.gstin || val('')}
                            {data.gstinWarning && <Badge tone="warning">{data.gstinWarning}</Badge>}
                          </span>
                        ) : (
                          'Not registered'
                        ),
                    },
                  ]}
                />
              </Card>
              <Card title="Address and settings">
                <KeyValueList
                  items={[
                    { label: 'Registered address', value: val(data.address) },
                    { label: 'City', value: val(data.city) },
                    { label: 'District', value: data.district },
                    { label: 'PIN code', value: val(data.pin) },
                    { label: 'State', value: val(data.state) },
                    { label: 'Official email', value: data.officialEmail },
                    { label: 'Phone', value: data.phone },
                    { label: 'Website', value: data.website },
                    { label: 'Logo', value: data.logoName },
                    { label: 'Default language', value: LANGUAGE_NAMES[data.language] },
                    { label: 'Time zone', value: TIMEZONE_NAMES[data.timezone] },
                    { label: 'Financial year', value: data.financialYear },
                  ]}
                />
              </Card>
            </div>
            {editing && <EditProfileDrawer open onClose={() => setEditing(false)} profile={data} />}
          </>
        )}
      </QueryState>
    </div>
  );
}
