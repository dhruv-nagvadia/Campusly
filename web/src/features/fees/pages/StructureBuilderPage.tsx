import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { StructureEditorDto } from '@/api/dto/fees';
import { useCreateStructureMutation, useGetStructureEditorQuery, useSaveStructureMutation, useSubmitStructureMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, PageHeader, useToast } from '@/components/ui';
import { focusFirstError, serverFields } from '../../students/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { FRC_REASON } from '../parts/StructureBits';
import { AmountsSection, ClassesSection, FrcSection, NameSection, PlanSection, problemsOf, SplitSection, toInput, TotalsSection, useStructureForm } from '../parts/structureForm';
import styles from '../fees.module.css';

/** Flow 11, screen 11: build one price list for a group of classes in a year. New (`/new?yearId=`) and edit (`/:structureId/edit`). */
export function StructureBuilderPage() {
  const { schoolId } = useSchoolArea();
  const { structureId } = useParams();
  const [params] = useSearchParams();
  useDocumentTitle(structureId ? 'Edit fee structure' : 'New fee structure');
  const yearId = params.get('yearId') ?? undefined;
  const { data, isLoading, error, refetch } = useGetStructureEditorQuery({ schoolId, ...(structureId ? { structureId } : { yearId }) });
  const notFound = !!error && typeof error === 'object' && 'status' in error && error.status === 404;
  return (
    <div className={styles.page}>
      <PageHeader
        title={structureId ? 'Edit fee structure' : 'New fee structure'}
        subtitle={data ? `${data.schoolName} · ${data.year.name}` : undefined}
        breadcrumb={[{ label: 'Fee structures', to: `/schools/${schoolId}/fees/structures` }, { label: structureId ? 'Edit' : 'New structure' }]}
      />
      {notFound ? (
        <Alert tone="info" title="Not found">
          This fee structure was not found.
        </Alert>
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
          {data && <Builder key={data.structure?.id ?? 'new'} ed={data} schoolId={schoolId} />}
        </QueryState>
      )}
    </div>
  );
}

function Builder({ ed, schoolId }: { ed: StructureEditorDto; schoolId: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const f = useStructureForm(ed);
  const [create, creating] = useCreateStructureMutation();
  const [save, saving] = useSaveStructureMutation();
  const [submit, submitting] = useSubmitStructureMutation();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const existing = ed.structure;
  const locked = !!existing && !existing.can.edit;
  const busy = creating.isLoading || saving.isLoading || submitting.isLoading;
  const aboveFrc = f.totals.state === 'above';

  const run = async (andSubmit: boolean) => {
    setFormError(null);
    const found = problemsOf(f.form, f.heads, ed);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstError();
      return;
    }
    setErrors({});
    const body = toInput(f.form, f.heads, ed.year.id);
    try {
      const saved = existing ? await save({ schoolId, structureId: existing.id, body }).unwrap() : await create({ schoolId, body }).unwrap();
      if (andSubmit) {
        const r = await submit({ schoolId, structureId: saved.id }).unwrap();
        toast(r.role === 'principal' ? 'Sent to the Principal for review' : 'Sent to the Trustee for approval');
      } else toast('Saved as draft');
      navigate(`/schools/${schoolId}/fees/structures/${saved.id}`);
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const section = { f, ed, errors, readOnly: locked };
  return (
    <div className={styles.stack}>
      {locked && <Alert tone="info">This structure is {existing?.status.toLowerCase()}. It can only be edited while it is a draft or returned.</Alert>}
      {existing?.status === 'Returned' && existing.returnNote && (
        <Alert tone="warning" title="Returned">
          {existing.returnNote}
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}
      <NameSection {...section} />
      <ClassesSection {...section} />
      <PlanSection {...section} />
      <AmountsSection {...section} />
      <SplitSection {...section} />
      <FrcSection {...section} />
      <TotalsSection f={f} />
      <div className={styles.stickyFooter}>
        <Button variant="secondary" disabled={busy} onClick={() => navigate(existing ? `/schools/${schoolId}/fees/structures/${existing.id}` : `/schools/${schoolId}/fees/structures`)}>
          Cancel
        </Button>
        <Button variant="secondary" loading={creating.isLoading || saving.isLoading} disabled={locked || busy} onClick={() => void run(false)}>
          Save draft
        </Button>
        <Button loading={submitting.isLoading} disabled={locked || busy || aboveFrc} title={aboveFrc ? FRC_REASON : undefined} onClick={() => void run(true)}>
          Submit for review
        </Button>
      </div>
      {aboveFrc && <p className={styles.small}>{FRC_REASON}</p>}
    </div>
  );
}
