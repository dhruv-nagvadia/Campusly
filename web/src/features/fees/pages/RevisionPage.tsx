import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { RevisionEditorDto, RevisionInput, StructureDetailDto, StructureEditorDto } from '@/api/dto/fees';
import { useGetRevisionEditorQuery, useGetStructureEditorQuery, useSaveStructureMutation, useStartRevisionMutation, useSubmitStructureMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, PageHeader, Select, TextArea, useToast } from '@/components/ui';
import { REASON_ERROR, REASON_MIN } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields } from '../../students/forms';
import { FRC_REASON, FrcBadge } from '../parts/StructureBits';
import { AmountsSection, FrcSection, initialForm, PlanSection, problemsOf, toInput, TotalsSection, useStructureForm, type Cell } from '../parts/structureForm';
import styles from '../fees.module.css';

/** Flow 11, screen 14: change an approved structure during the year, with the same approval and a clear record. */
export function RevisionPage() {
  const { schoolId } = useSchoolArea();
  const { structureId = '' } = useParams();
  useDocumentTitle('Create revision');
  const rev = useGetRevisionEditorQuery({ schoolId, structureId });
  const editor = useGetStructureEditorQuery({ schoolId, structureId });
  const loading = rev.isLoading || editor.isLoading;
  const error = rev.error ?? editor.error;
  const notFound = !!error && typeof error === 'object' && 'status' in error && error.status === 404;
  return (
    <div className={styles.page}>
      <PageHeader
        title="Create revision"
        subtitle={rev.data ? `${rev.data.approved.name} · ${rev.data.approved.yearName}` : undefined}
        breadcrumb={[{ label: 'Fee structures', to: `/schools/${schoolId}/fees/structures` }, { label: rev.data?.approved.name ?? 'Structure', to: `/schools/${schoolId}/fees/structures/${structureId}` }, { label: 'Revision' }]}
      />
      {notFound ? (
        <Alert tone="info" title="Not found">
          This fee structure was not found.
        </Alert>
      ) : (
        <QueryState loading={loading} error={error} retry={() => { void rev.refetch(); void editor.refetch(); }} lines={10}>
          {rev.data && editor.data && <Revision key={rev.data.draft?.id ?? 'new'} rev={rev.data} editor={editor.data} schoolId={schoolId} />}
        </QueryState>
      )}
    </div>
  );
}

function Revision({ rev, editor, schoolId }: { rev: RevisionEditorDto; editor: StructureEditorDto; schoolId: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const approved = rev.approved;
  const draft = rev.draft;
  const ed: StructureEditorDto = { ...editor, structure: draft ?? approved };
  const f = useStructureForm(ed);
  const baseline = initialForm({ ...editor, structure: approved });
  const [start, starting] = useStartRevisionMutation();
  const [save, saving] = useSaveStructureMutation();
  const [submit, submitting] = useSubmitStructureMutation();
  const [effectiveFrom, setEffectiveFrom] = useState(String(draft?.effectiveFrom ?? rev.startable[0] ?? ''));
  const [reason, setReason] = useState(draft?.revisionReason ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const busy = starting.isLoading || saving.isLoading || submitting.isLoading;
  const aboveFrc = f.totals.state === 'above';
  const noInstalment = rev.startable.length === 0;

  const changed = (headId: string, key: keyof Cell): boolean => (f.form.cells[headId]?.[key] ?? '') !== (baseline.cells[headId]?.[key] ?? '');
  const changedHeads = f.heads.filter((h) => (['base', 'boarder', 'staffWard'] as const).some((k) => changed(h.id, k))).length;
  const datesChanged = f.form.dueDates.some((d, i) => d !== baseline.dueDates[i]);
  const frcChanged = f.form.frcApplies !== baseline.frcApplies || f.form.frcAmount !== baseline.frcAmount || f.form.frcOrder !== baseline.frcOrder;

  const run = async (andSubmit: boolean) => {
    setFormError(null);
    const found = problemsOf(f.form, f.heads, ed);
    const reasonText = reason.trim();
    if (reasonText.length < REASON_MIN) found.reason = reasonText ? REASON_ERROR : 'Required';
    if (!effectiveFrom) found.effectiveFrom = 'Pick an instalment that is not yet due.';
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstError();
      return;
    }
    setErrors({});
    const body: RevisionInput = { ...toInput(f.form, f.heads, ed.year.id), effectiveFrom: Number(effectiveFrom), reason: reasonText };
    try {
      const saved = draft ? await save({ schoolId, structureId: draft.id, body }).unwrap() : await start({ schoolId, structureId: approved.id, body }).unwrap();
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

  const section = { f, ed, errors };
  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      {noInstalment && <Alert tone="warning">Every instalment of this year is already due, so a revision cannot start from any of them.</Alert>}
      <Alert tone="info">The approved version keeps billing until the revision is approved. Amounts already paid stay as paid; a paid amount above the new figure becomes credit on the student's plan.</Alert>

      <div className={styles.pair}>
        <ApprovedColumn approved={approved} />
        <Card title="Revision">
          <div className={styles.stack}>
            <Select
              label="Effective from"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              error={errors.effectiveFrom}
              disabled={noInstalment}
              placeholder="Pick an instalment"
              helper="Only instalments that are not yet due can change."
              options={rev.startable.map((n) => ({ value: String(n), label: approved.instalments.find((i) => i.no === n)?.label ?? `Instalment ${n}` }))}
            />
            <TextArea label="Reason for the change" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper={`At least ${REASON_MIN} characters. For example: new FRC order`} />
          </div>
        </Card>
      </div>

      <PlanSection {...section} lockPlan />
      <AmountsSection {...section} changed={changed} />
      <FrcSection {...section} />
      <TotalsSection f={f} />
      <Card title="What changes">
        <ul className={styles.stackTight} style={{ margin: 0, paddingLeft: 'var(--space-20)' }}>
          <li>{changedHeads === 0 ? 'No amount changed' : `${changedHeads} fee head${changedHeads === 1 ? '' : 's'} changed`}</li>
          <li>{datesChanged ? 'Due dates changed' : 'Due dates unchanged'}</li>
          <li>{`New annual fee (compulsory): ${formatPaise(f.totals.compulsory)}`}</li>
          <li>{frcChanged ? 'FRC details changed' : 'FRC details unchanged'}</li>
        </ul>
      </Card>

      <div className={styles.stickyFooter}>
        <Button variant="secondary" disabled={busy} onClick={() => navigate(`/schools/${schoolId}/fees/structures/${approved.id}`)}>
          Cancel
        </Button>
        <Button variant="secondary" loading={starting.isLoading || saving.isLoading} disabled={busy || noInstalment} onClick={() => void run(false)}>
          Save draft
        </Button>
        <Button loading={submitting.isLoading} disabled={busy || noInstalment || aboveFrc} title={aboveFrc ? FRC_REASON : undefined} onClick={() => void run(true)}>
          Submit for review
        </Button>
      </div>
      {aboveFrc && <p className={styles.small}>{FRC_REASON}</p>}
    </div>
  );
}

function ApprovedColumn({ approved }: { approved: StructureDetailDto }) {
  return (
    <Card title="Approved version" actions={<span className={styles.small}>{`Version ${approved.version} · read only`}</span>}>
      <div className={styles.stack}>
        <dl className={styles.totals}>
          <div>
            <dt>Annual fee (compulsory)</dt>
            <dd>{formatPaise(approved.compulsory)}</dd>
          </div>
          <div>
            <dt>One-time (new students only)</dt>
            <dd>{formatPaise(approved.oneTime)}</dd>
          </div>
        </dl>
        <div className={styles.tableScroll}>
          <table className={styles.lineTable}>
            <caption className="sr-only">Approved amounts</caption>
            <thead>
              <tr>
                <th scope="col">Fee head</th>
                <th scope="col" className={styles.right}>
                  Base
                </th>
              </tr>
            </thead>
            <tbody>
              {approved.rows.map((r) => (
                <tr key={r.headId}>
                  <th scope="row" style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}>
                    {r.name}
                  </th>
                  <td className={`${styles.right} ${styles.num}`}>{formatPaise(r.base)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <FrcBadge frc={approved.frc} />
        <p className={styles.small}>{`Instalments: ${approved.instalments.map((i) => i.label).join(', ')}`}</p>
      </div>
    </Card>
  );
}
