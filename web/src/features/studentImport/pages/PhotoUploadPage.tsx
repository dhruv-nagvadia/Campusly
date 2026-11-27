import { CheckCircle2, Download } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { PhotoMatchDto, PhotoPreviewDto, PhotoResultDto, PhotoUploadInput, WithoutPhotoDto } from '@/api/dto/studentImport';
import { useCheckPhotosMutation, useGetImportStateQuery, useUploadPhotosMutation } from '@/api/endpoints/studentImport';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, FileField, PageHeader, Spinner, Switch, type Column } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { PHOTO_ZIP_ACCEPT, PHOTO_ZIP_MAX_BYTES } from '@/domain/students';
import { formatFileSize } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { downloadText } from '../../staff/importFile';
import { readZipEntries, ZipError } from '../zip';
import styles from '../studentImport.module.css';

const SHOWN = 100;
const ACTION_LABEL: Record<PhotoMatchDto['action'], string> = { add: 'New photo', replace: 'Replaces old photo', keep: 'Old photo kept' };
const ACTION_TONE = { add: 'success', replace: 'info', keep: 'neutral' } as const;

const csvCell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const withoutCsv = (list: WithoutPhotoDto[]): string => ['Admission number,Student,Class', ...list.map((s) => [s.admissionNo, s.studentName, s.className].map(csvCell).join(','))].join('\n') + '\n';

/** Flow 9, screen 17: Put photos on profiles in one go, matched by admission number. Only the names and sizes of the files in the zip are sent. */
export function PhotoUploadPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const state = useGetImportStateQuery({ schoolId });
  const [check, checking] = useCheckPhotosMutation();
  const [upload, uploading] = useUploadPhotosMutation();
  const [zip, setZip] = useState<{ name: string; size: number } | null>(null);
  const [files, setFiles] = useState<PhotoUploadInput['files']>([]);
  const [replace, setReplace] = useState(true);
  const [preview, setPreview] = useState<PhotoPreviewDto | null>(null);
  const [result, setResult] = useState<PhotoResultDto | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  useDocumentTitle('Upload photos');

  const studentsPath = `/schools/${schoolId}/students`;
  const name = state.data?.schoolName ?? '';

  const runCheck = async (zipName: string, list: PhotoUploadInput['files'], replaceExisting: boolean) => {
    setFormError(null);
    try {
      setPreview(await check({ schoolId, body: { zipName, files: list, replaceExisting } }).unwrap());
    } catch (e) {
      setPreview(null);
      setFormError(errorMessage(e));
    }
  };

  const onFile = async (file: File | null) => {
    setFileError(undefined);
    setFormError(null);
    setPreview(null);
    setZip(null);
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) return setFileError('Upload a .zip file of photos. Each photo is named with the admission number.');
    if (file.size > PHOTO_ZIP_MAX_BYTES) return setFileError(`This zip is larger than ${formatFileSize(PHOTO_ZIP_MAX_BYTES)}. Split the photos by class and upload one zip for each.`);
    try {
      const entries = await readZipEntries(file);
      const list = entries.filter((e) => !e.name.endsWith('/')).map((e) => ({ name: e.name, size: e.size }));
      if (list.length === 0) return setFileError('The zip has no photos.');
      setZip({ name: file.name, size: file.size });
      setFiles(list);
      await runCheck(file.name, list, replace);
    } catch (e) {
      setFileError(e instanceof ZipError ? e.message : errorMessage(e));
    }
  };

  const onReplace = (value: boolean) => {
    setReplace(value);
    if (zip) void runCheck(zip.name, files, value);
  };

  const confirm = async () => {
    if (!zip) return;
    setFormError(null);
    try {
      setResult(await upload({ schoolId, body: { zipName: zip.name, files, replaceExisting: replace } }).unwrap());
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const again = () => {
    setZip(null);
    setFiles([]);
    setPreview(null);
    setResult(null);
    setFormError(null);
  };

  const columns: Column<PhotoMatchDto>[] = [
    { key: 'file', header: 'File', cell: (m) => <span className={styles.fileLine}>{m.fileName}</span> },
    { key: 'adm', header: 'Admission number', cell: (m) => m.admissionNo },
    { key: 'student', header: 'Student', cell: (m) => `${m.studentName} (${m.className})` },
    { key: 'action', header: 'What happens', cell: (m) => <Badge tone={ACTION_TONE[m.action]}>{ACTION_LABEL[m.action]}</Badge> },
  ];

  const canUpload = !!preview && preview.matched.some((m) => m.action !== 'keep');

  return (
    <div className={styles.page}>
      <PageHeader
        title="Upload photos"
        subtitle={name}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Students', to: studentsPath }, { label: 'Upload photos' }] : [{ label: 'Students', to: studentsPath }, { label: 'Upload photos' }]}
      />
      <QueryState loading={state.isLoading} error={state.error} retry={() => void state.refetch()} lines={4}>
        {state.data &&
          (state.data.readOnlyReason ? (
            <Alert tone="info">{state.data.readOnlyReason}</Alert>
          ) : result ? (
            <Card>
              <div className={styles.stack}>
                <Alert tone="success" title="Upload finished">
                  <span className={styles.inline}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {result.message}
                  </span>
                </Alert>
                <div className={styles.summary}>
                  <Stat label="Added" value={result.added} />
                  <Stat label="Replaced" value={result.replaced} />
                  <Stat label="Kept as they were" value={result.kept} />
                  <Stat label="Not matched" value={result.notMatched} />
                  <Stat label="Rejected" value={result.rejected} />
                </div>
                <WithoutList list={result.withoutPhoto} />
                <div className={styles.pageActions}>
                  <Button variant="secondary" onClick={again}>
                    Upload another zip
                  </Button>
                  <ButtonLink to={studentsPath}>Go to Students</ButtonLink>
                </div>
              </div>
            </Card>
          ) : (
            <>
              {formError && <Alert tone="danger">{formError}</Alert>}
              <Card title="Upload a zip of photos">
                <div className={styles.stack}>
                  <p className={styles.muted}>
                    Use JPG or PNG photos, 2 MB or less each. Name every photo with the student&apos;s admission number, for example BOP-2026-0101.jpg. Slashes and dashes do not matter. For a large school, upload one zip for each class.
                  </p>
                  {checking.isLoading ? (
                    <div className={styles.inline}>
                      <Spinner /> <span className={styles.muted}>Matching the photos to students...</span>
                    </div>
                  ) : (
                    <FileField label="Zip file" file={zip} onFile={(f) => void onFile(f)} accept={PHOTO_ZIP_ACCEPT} error={fileError} helper="The photos stay on your computer for now. Only the file names are checked on this step." />
                  )}
                  <Switch label="Replace existing photos" checked={replace} onChange={(e) => onReplace(e.target.checked)} helper="When off, students who already have a photo keep it." />
                </div>
              </Card>

              {preview && (
                <>
                  <Card title="Preview">
                    <div className={styles.stack}>
                      <div className={styles.summary}>
                        <Stat label="Matched" value={preview.matched.length} />
                        <Stat label="Not matched" value={preview.notMatched.length} />
                        <Stat label="Rejected" value={preview.rejected.length} />
                        <Stat label="Still without a photo" value={preview.withoutPhoto.length} />
                      </div>
                      {preview.matched.length > 0 && (
                        <>
                          <div className={styles.tableOnly}>
                            <DataTable caption="Matched photos" columns={columns} rows={preview.matched.slice(0, SHOWN)} rowKey={(m) => m.fileName} />
                          </div>
                          <div className={styles.cardsOnly}>
                            {preview.matched.slice(0, SHOWN).map((m) => (
                              <div key={m.fileName} className={styles.itemCard}>
                                <div className={styles.itemHead}>
                                  <strong>{m.studentName}</strong>
                                  <Badge tone={ACTION_TONE[m.action]}>{ACTION_LABEL[m.action]}</Badge>
                                </div>
                                <span className={styles.small}>
                                  {m.admissionNo} · {m.className}
                                </span>
                                <span className={`${styles.small} ${styles.fileLine}`}>{m.fileName}</span>
                              </div>
                            ))}
                          </div>
                          {preview.matched.length > SHOWN && <p className={styles.small}>Showing the first {SHOWN} of {preview.matched.length} matched photos.</p>}
                        </>
                      )}
                      <Problems title="Not matched" hint="No student has this admission number. Rename the file and upload again." list={preview.notMatched} />
                      <Problems title="Rejected" hint="These files cannot be used." list={preview.rejected} />
                      <WithoutList list={preview.withoutPhoto} />
                    </div>
                  </Card>
                </>
              )}

              <div className={styles.pageActions}>
                <Button variant="secondary" onClick={again} disabled={!zip || uploading.isLoading}>
                  Start again
                </Button>
                <Button onClick={() => void confirm()} loading={uploading.isLoading} disabled={!canUpload}>
                  {preview && canUpload ? `Upload ${preview.matched.filter((m) => m.action !== 'keep').length} photos` : 'Upload photos'}
                </Button>
              </div>
              {!canUpload && <p className={styles.small}>{!preview ? 'Choose a zip first. You see what will happen before anything is saved.' : 'No photo in this zip would be added or replaced.'}</p>}
            </>
          ))}
      </QueryState>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statNumber}>{value.toLocaleString('en-IN')}</span>
      <span className={styles.muted}>{label}</span>
    </div>
  );
}

function Problems({ title, hint, list }: { title: string; hint: string; list: { fileName: string; reason: string }[] }) {
  if (list.length === 0) return null;
  return (
    <div className={styles.tight}>
      <strong>
        {title} ({list.length})
      </strong>
      <p className={styles.small}>{hint}</p>
      <ul className={styles.listBox}>
        {list.slice(0, SHOWN).map((p, i) => (
          <li key={`${p.fileName}-${i}`} className={styles.fileLine}>
            {p.fileName}: {p.reason}
          </li>
        ))}
      </ul>
      {list.length > SHOWN && <p className={styles.small}>Showing the first {SHOWN} of {list.length}.</p>}
    </div>
  );
}

function WithoutList({ list }: { list: WithoutPhotoDto[] }) {
  if (list.length === 0) return <p className={styles.muted}>Every student has a photo.</p>;
  return (
    <div className={styles.tight}>
      <strong>Students still without a photo ({list.length})</strong>
      <ul className={styles.listBox}>
        {list.slice(0, 10).map((s) => (
          <li key={s.admissionNo}>
            {s.studentName} ({s.className}, {s.admissionNo})
          </li>
        ))}
      </ul>
      {list.length > 10 && <p className={styles.small}>And {list.length - 10} more. Download the list to see everyone.</p>}
      <div>
        <Button variant="secondary" size="sm" iconLeft={<Download size={14} aria-hidden="true" />} onClick={() => downloadText('students-without-photo.csv', withoutCsv(list))}>
          Download list
        </Button>
      </div>
    </div>
  );
}
